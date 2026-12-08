# Guía para Compilar APK (Android / Android TV) y EXE (Windows)

## Requisitos en tu máquina de compilación (con SDK Flutter descargado localmente)
1. Coloca los artefactos en `clients/flutter_app/`.
2. Ejecuta `flutter pub get` (con caché pub local si compilas sin conexión).

## Generar APK para Android y Android TV / Google TV
```bash
flutter build apk --release --split-per-abi
```
Salida: `build/app/outputs/flutter-apk/app-arm64-v8a-release.apk`.
Para televisores Android TV / Google TV, instala el APK vía ADB local (`adb connect IP_TV:5555 && adb install app-arm64-v8a-release.apk`) o usa el **Modo TV Web Local** directamente desde el navegador del televisor en `http://IP-SERVIDOR/?view=tv`.

## Generar ejecutable Windows (.exe)
```powershell
flutter build windows --release
```
Salida: `build\windows\x64\runner\Release\zytalk_local_client.exe`.
