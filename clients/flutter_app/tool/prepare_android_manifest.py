#!/usr/bin/env python3
"""Prepare the generated Flutter Android manifest for ZY TALK LOCAL."""
from pathlib import Path
import re

manifest = Path(__file__).resolve().parents[1] / "android" / "app" / "src" / "main" / "AndroidManifest.xml"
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
missing = [line for line in permissions if line.split('android:name="', 1)[1].split('"', 1)[0] not in text]
if missing:
    text = text[:root.end()] + "\n" + "\n".join(missing) + text[root.end():]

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
print(f"Manifest Android preparado: {manifest}")
