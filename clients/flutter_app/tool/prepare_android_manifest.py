#!/usr/bin/env python3
"""Prepare Android LAN permissions, Android TV launcher and Gradle settings."""
from pathlib import Path
import re

project = Path(__file__).resolve().parents[1]
manifest = project / "android" / "app" / "src" / "main" / "AndroidManifest.xml"
if not manifest.is_file():
    raise SystemExit(f"AndroidManifest.xml no encontrado: {manifest}")

text = manifest.read_text(encoding="utf-8")
root = re.search(r"<manifest\b[^>]*>", text)
if not root:
    raise SystemExit("No se encontró la etiqueta <manifest>.")

permissions = [
    '    <uses-permission android:name="android.permission.INTERNET" />',
    '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />',
    '    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE" />',
    '    <uses-permission android:name="android.permission.CAMERA" />',
    '    <uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '    <uses-permission android:name="android.permission.WAKE_LOCK" />',
    '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />',
    '    <uses-feature android:name="android.hardware.microphone" android:required="false" />',
    '    <uses-feature android:name="android.software.leanback" android:required="false" />',
]
for line in permissions:
    permission_name = line.split('android:name="', 1)[1].split('"', 1)[0]
    if not re.search(r'android:name="' + re.escape(permission_name) + r'"', text):
        text = text[:root.end()] + "\n" + line + text[root.end():]

app = re.search(r"<application\b", text)
if not app:
    raise SystemExit("No se encontró la etiqueta <application>.")
app_tag_end = text.find(">", app.start())
if "android:usesCleartextTraffic=" not in text[app.start():app_tag_end]:
    text = text[:app.end()] + ' android:usesCleartextTraffic="true"' + text[app.end():]

if "android.intent.category.LEANBACK_LAUNCHER" not in text:
    activity_end = text.find("</activity>")
    if activity_end < 0:
        raise SystemExit("No se encontró </activity> para añadir el launcher de Android TV.")
    tv_filter = """            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
            </intent-filter>
"""
    text = text[:activity_end] + tv_filter + text[activity_end:]

manifest.write_text(text, encoding="utf-8")

# AndroidX requires compileSdk 36. flutter_local_notifications also uses desugaring.
kts = project / "android" / "app" / "build.gradle.kts"
groovy = project / "android" / "app" / "build.gradle"
gradle = kts if kts.is_file() else groovy
if not gradle.is_file():
    raise SystemExit("No se encontró android/app/build.gradle(.kts).")

g = gradle.read_text(encoding="utf-8")
is_kotlin = gradle.suffix == ".kts"

if is_kotlin:
    sdk_pattern = re.compile(r"(?m)^(\s*compileSdk\s*=\s*)[^\r\n]+")
else:
    sdk_pattern = re.compile(r"(?m)^(\s*compileSdk(?:Version)?\s*[ =]?\s*)[^\r\n]+")
g, sdk_updates = sdk_pattern.subn(lambda match: match.group(1) + "36", g, count=1)
if sdk_updates != 1:
    raise SystemExit("No se pudo establecer compileSdk 36 en el archivo Gradle generado.")

if is_kotlin:
    if "isCoreLibraryDesugaringEnabled = true" not in g:
        compile_block = re.search(r"compileOptions\s*\{[^}]*\}", g, flags=re.S)
        if compile_block:
            block = compile_block.group(0)
            block = block[:-1] + "\n        isCoreLibraryDesugaringEnabled = true\n    }"
            g = g[:compile_block.start()] + block + g[compile_block.end():]
        else:
            android_block = re.search(r"android\s*\{", g)
            if not android_block:
                raise SystemExit("No se encontró el bloque android en build.gradle.kts.")
            insertion = """
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }
"""
            g = g[:android_block.end()] + insertion + g[android_block.end():]

    if "com.android.tools:desugar_jdk_libs" not in g:
        dep_block = re.search(r"dependencies\s*\{", g)
        if not dep_block:
            g += '\ndependencies {\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")\n}\n'
        else:
            g = g[:dep_block.end()] + '\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")' + g[dep_block.end():]
else:
    if "coreLibraryDesugaringEnabled true" not in g:
        compile_block = re.search(r"compileOptions\s*\{[^}]*\}", g, flags=re.S)
        if compile_block:
            block = compile_block.group(0)
            block = block[:-1] + "\n        coreLibraryDesugaringEnabled true\n    }"
            g = g[:compile_block.start()] + block + g[compile_block.end():]
        else:
            android_block = re.search(r"android\s*\{", g)
            if not android_block:
                raise SystemExit("No se encontró el bloque android en build.gradle.")
            insertion = """
    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
        coreLibraryDesugaringEnabled true
    }
"""
            g = g[:android_block.end()] + insertion + g[android_block.end():]

    if "com.android.tools:desugar_jdk_libs" not in g:
        dep_block = re.search(r"dependencies\s*\{", g)
        if not dep_block:
            g += "\ndependencies {\n    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.4'\n}\n"
        else:
            g = g[:dep_block.end()] + "\n    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.4'" + g[dep_block.end():]

gradle.write_text(g, encoding="utf-8")

# Add a Google-hosted Maven Central mirror before the public central endpoints.
# This reduces the chance of release builds failing on temporary HTTP 429 limits.
settings_kts = project / "android" / "settings.gradle.kts"
settings_groovy = project / "android" / "settings.gradle"
settings = settings_kts if settings_kts.is_file() else settings_groovy
if not settings.is_file():
    raise SystemExit("No se encontró android/settings.gradle(.kts) para configurar los repositorios Maven.")

settings_text = settings.read_text(encoding="utf-8")
mirror_url = "https://maven-central.storage-download.googleapis.com/maven2/"
if mirror_url not in settings_text:
    if settings.suffix == ".kts":
        mirror_line = f'        maven {{ url = uri("{mirror_url}") }}'
    else:
        mirror_line = f'        maven {{ url "{mirror_url}" }}'

    repository_pattern = re.compile(r"(repositories\s*\{)")
    settings_text, count = repository_pattern.subn(
        lambda match: match.group(1) + "\n" + mirror_line,
        settings_text
    )
    if count == 0:
        raise SystemExit("No se encontraron bloques repositories en android/settings.gradle.")
    settings.write_text(settings_text, encoding="utf-8")

print(f"Manifest Android preparado: {manifest}")
print(f"compileSdk 36 y desugaring configurados: {gradle}")
print(f"Mirror Maven Central configurado: {settings}")
