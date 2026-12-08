# Compilar el cliente Android y el instalador Windows

ZY TALK LOCAL incluye un cliente Flutter compartido para Android, Android TV y Windows. El servidor LAN se instala aparte mediante deploy/scripts/install.ps1.

## Opción A: generar los dos artefactos en GitHub Actions

1. Abre el repositorio y entra en **Actions**.
2. Selecciona **Build ZY TALK LOCAL clients**.
3. Pulsa **Run workflow** en la rama main.
4. Espera a que terminen los trabajos Android y Windows.
5. Abre la ejecución y descarga los artefactos:
   - **zy-talk-android-apk**: APK universal app-release.apk.
   - **zy-talk-windows-installer**: instalador ZY-TALK-LOCAL-Setup-1.0.0-x64.exe y paquete portátil.

El flujo también se ejecuta al insertar cambios en el cliente Flutter, el instalador o el propio workflow.

## Opción B: compilar localmente en Windows

### Requisitos
- Flutter SDK estable.
- Android SDK y Android Build Tools para el APK.
- Visual Studio 2022 con la carga de trabajo **Desktop development with C++** para Windows.
- Python 3 para preparar el manifiesto Android.
- Inno Setup 6 o 7 para crear el instalador.

Abre PowerShell en la raíz del repositorio y ejecuta:

    Set-ExecutionPolicy -Scope Process Bypass
    .\deploy\scripts\build-clients.ps1

Los archivos aparecerán en artifacts/:
- ZY-TALK-LOCAL-Android.apk
- ZY-TALK-LOCAL-Setup-1.0.0-x64.exe

El script genera los directorios nativos de Android y Windows que no están versionados en el repositorio, prepara los permisos LAN/cámara/micrófono y el launcher Android TV, descarga las dependencias Flutter y construye ambos clientes.

## Comandos manuales

Desde clients/flutter_app:

    flutter create --no-pub --platforms=android,windows --org com.ilustre --project-name zytalk_local_client .
    python tool/prepare_android_manifest.py
    flutter pub get
    flutter build apk --release
    flutter build windows --release

La salida Android está en build/app/outputs/flutter-apk/app-release.apk.
La salida Windows está en build/windows/x64/runner/Release/.

Para Android TV / Google TV se utiliza el mismo APK, con launcher Leanback opcional. La compatibilidad final depende del dispositivo, de la cámara/micrófono disponibles y de la versión Android.

## Importante: cliente vs. servidor

El instalador Windows de esta compilación instala el **cliente de escritorio Flutter**. No instala Docker ni el servidor central. El servidor de la plataforma sigue instalándose por separado con deploy/scripts/install.ps1 y requiere Docker Desktop/WSL2.

El cliente necesita la IP local del servidor y se conecta a través de la LAN. El APK solicita permisos de red, cámara y micrófono. El manifiesto permite HTTP para la conexión LAN inicial; úsalo únicamente en una red privada de confianza y no expongas los puertos del servidor a Internet.

## Estado y pruebas

La compilación genera los artefactos, pero no demuestra por sí sola que toda la experiencia de mensajería y llamadas nativas esté terminada. El cliente Flutter actual contiene la pantalla inicial de descubrimiento LAN, la vista TV inicial y el servicio LiveKit; hay que completar/integrar y probar en dispositivos físicos las pantallas de chat, autenticación, llamadas y notificaciones antes de declarar el cliente móvil/Windows listo para producción.
