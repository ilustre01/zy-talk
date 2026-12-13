# Estado Real de Implementación — ZY TALK LOCAL

## 1. Funciones presentes en la aplicación web
- Autenticación local con hash scrypt, tokens HMAC-SHA256 y bloqueo por intentos fallidos.
- Primer acceso administrativo mediante reclamación (/api/admin/claim) o variable ZY_ADMIN_PASSCODE.
- Mensajería en tiempo real por WebSocket (/ws): conversaciones directas y grupos, respuestas, reacciones, edición, eliminación, indicadores de entrega/lectura y búsqueda.
- Transferencia de archivos en disco (data/uploads/), vista previa, descarga segura y límite configurable.
- Estados, directorio de contactos, bloqueo y reportes.
- Llamadas de voz y videollamadas WebRTC entre pares mediante señalización WebSocket local (webrtc:offer, webrtc:answer, webrtc:ice, call:media-state).
- Panel administrativo Web: dashboard, CPU/RAM/almacenamiento, gestión de usuarios y dispositivos, red LAN, respaldos/restauración y explorador de archivos de despliegue.
- Modo Smart TV web optimizado para navegación por teclado/cruceta.

## 2. Instalación Windows standalone
- El nuevo instalador de Windows incluye el runtime Node.js y el backend empaquetado.
- Ejecuta el servidor como tarea automática de Windows, sin Docker Desktop, XAMPP ni Node.js instalado externamente.
- Usa el almacén JSON local para las cuentas, conversaciones, sesiones y configuración. Archivos y copias quedan bajo C:\ProgramData\ZY TALK LOCAL\data.
- Publica la aplicación/API en TCP 3000 y el panel en TCP 8080.
- El descubrimiento local responde en UDP 41234. El Firewall se configura para el perfil Private.
- Para la versión web, las llamadas usan WebRTC P2P dentro de la LAN. La configuración actual usa iceServers: [], no LiveKit/Coturn.

## 3. Servicios opcionales que ya no son requisito del instalador standalone
PostgreSQL, Redis, MinIO, LiveKit, Coturn y Nginx permanecen en los archivos de despliegue Docker para escenarios alternativos o ampliaciones futuras. No forman parte de la instalación standalone y el backend actual no migra su almacén JSON a PostgreSQL.

## 4. Pendiente de validación
- Probar el instalador en Windows 10/11 físico y confirmar actualización/desinstalación conservando datos.
- Integración completa del cliente Flutter/Android con autenticación, chats, archivos y llamadas del backend web; el APK compilado por CI no significa que todas las funciones estén terminadas.
- Pruebas de red real con móviles y TVs, incluyendo permisos de cámara/micrófono, aislamiento Wi-Fi y descubrimiento UDP.
- Pruebas de carga reales con múltiples usuarios y llamadas simultáneas.
- Cifrado de extremo a extremo (E2EE): la arquitectura de identidad por dispositivo está preparada, pero E2EE criptográfico no está activado ni validado.
