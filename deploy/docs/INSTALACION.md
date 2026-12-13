# Instalación — ZY TALK LOCAL SERVER STANDALONE

## Requisitos
- Windows 10/11 de 64 bits.
- Red local Ethernet o Wi-Fi.
- No requiere Docker Desktop, XAMPP, Node.js ni MySQL instalado por separado.

## Instalación
1. Ejecuta ZY-TALK-LOCAL-SERVER-STANDALONE-Setup-1.1.0-x64.exe como administrador.
2. Completa el asistente.
3. El instalador incluye el runtime Node.js, compila la interfaz y registra una tarea de Windows que inicia el servidor al arrancar el PC.
4. La primera instalación crea un secreto de sesión y guarda la configuración fuera de Archivos de programa.

## Acceso
- Aplicación / API: http://IP-DEL-PC-SERVIDOR:3000
- Panel administrativo: http://IP-DEL-PC-SERVIDOR:8080
- Desde el propio PC: http://127.0.0.1:3000

Los móviles y ordenadores deben estar conectados a la misma red. Desactiva el aislamiento de clientes Wi-Fi del router si impide que los dispositivos se comuniquen entre sí.

## Descubrimiento local
El servicio responde a las solicitudes UDP de descubrimiento en el puerto 41234. El cliente Flutter intenta mDNS y utiliza UDP como alternativa.

## Datos persistentes
Las cuentas, mensajes, sesiones, configuración, archivos y copias de seguridad se almacenan en:
C:\ProgramData\ZY TALK LOCAL\data

La configuración y los registros están en:
C:\ProgramData\ZY TALK LOCAL\

Estos datos se conservan al actualizar o desinstalar la aplicación. No elimines esa carpeta si necesitas conservar los datos.

## Registros
C:\ProgramData\ZY TALK LOCAL\logs\server.log

## Funciones de llamadas
La versión web usa señalización WebSocket y conexiones WebRTC directas entre pares con configuración de ICE vacía, orientada a redes LAN. No requiere LiveKit ni Coturn para este modo. El rendimiento depende de la red, el navegador y los dispositivos. Las llamadas entre redes distintas o a través de Internet no están cubiertas por esta configuración local.

## Desinstalación
Utiliza Aplicaciones instaladas de Windows. Se detiene la tarea automática y se retiran las reglas de Firewall creadas por el instalador. La carpeta de datos se conserva para evitar pérdidas.

## Limitaciones conocidas
- El cliente Flutter/Android requiere integración y validación adicional en dispositivos físicos; el APK compilado no implica que todas las pantallas del cliente ya estén conectadas al backend web.
- No se ha validado carga de 100 usuarios ni llamadas simultáneas de grupo en hardware físico.
- El cifrado de extremo a extremo (E2EE) no está implementado.
