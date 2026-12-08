# Estado Real de Implementación — ZY TALK LOCAL

## 1. Funciones implementadas y operativas en el servidor actual
- Autenticación local segura con hash `scrypt` (compatible con migración Argon2id en contenedor), tokens HMAC-SHA256 revocables por dispositivo y bloqueo por intentos fallidos.
- Primer acceso administrativo mediante reclamo único (`/api/admin/claim`) o variable `ZY_ADMIN_PASSCODE`.
- Mensajería en tiempo real por WebSocket (`/ws`) en el mismo puerto HTTP: conversaciones 1 a 1, grupos, respuestas, reacciones emoji, edición, eliminación, indicadores enviado/recibido/leído, búsqueda en conversaciones/mensajes y cola local sin conexión con sincronización idempotente al reconectar.
- Transferencia real de archivos en disco (`data/uploads/`) con barra de progreso XHR, vista previa de imágenes/vídeo/audio/PDF, descarga segura y límite configurable.
- Estados (texto e imagen/vídeo con duración configurable y privacidad) y directorio de contactos con bloqueo y reporte al administrador.
- Llamadas de voz y videollamadas WebRTC reales entre pares mediante señalización WebSocket local (`webrtc:offer`, `webrtc:answer`, `webrtc:ice`, `call:media-state`), controles de micrófono, cámara, pantalla completa, cuadrícula multi-participante y recuperación local.
- Panel Administrativo Web completo (Dashboard con CPU/RAM/almacenamiento real, gestión de usuarios/dispositivos, control de servicios, red local + código QR, respaldos/restauración y descarga de scripts Docker/PowerShell/Flutter).
- Modo Smart TV local optimizado para navegación por teclado/cruceta (D-Pad).

## 2. Funciones que requieren configuración en el PC servidor Windows
- Ejecución de `deploy/scripts/install.ps1` en Windows con Docker Desktop para levantar PostgreSQL, Redis, MinIO, LiveKit SFU y Coturn STUN/TURN en la red LAN real.
- Certificados TLS internos autofirmados (`deploy/certs/`) si se exige HTTPS para `getUserMedia` desde otros dispositivos en LAN (en Chromium, `http://localhost` permite cámara/micrófono; en otras IPs LAN se requiere HTTPS local o flag de origen seguro).

## 3. Funciones pendientes o que requieren compilación y pruebas en dispositivos físicos
- Compilación nativa del proyecto Flutter (`clients/flutter_app/`) a `.apk` y `.exe` en un entorno con Android SDK / Visual Studio C++ Build Tools.
- Pruebas de carga reales con 100 cuentas concurrentes y 4–8 flujos de vídeo simultáneos sobre LiveKit + Coturn en el router y hardware Ethernet/Wi-Fi físico de destino.
- Cifrado de extremo a extremo (E2EE): la arquitectura de identidad por dispositivo y sesiones está preparada, pero E2EE criptográfico (Signal/MLS) no está activado ni validado aún.
