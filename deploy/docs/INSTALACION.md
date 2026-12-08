# Guía de Instalación en PC Windows (Servidor LAN ZY TALK LOCAL)

## Requisitos previos
- PC con Windows 10/11 Pro o Windows Server conectado al router por Ethernet.
- Docker Desktop para Windows (con WSL2) instalado previamente.
- Node.js 22 LTS (solo si se ejecuta el modo directo sin Docker).

## Instalación rápida con Docker Compose
1. Copia o descarga la carpeta `deploy/` en `C:\zytalk-local\deploy`.
2. Abre PowerShell como **Administrador** y ejecuta:
   ```powershell
   Set-ExecutionPolicy Bypass -Scope Process -Force
   .\deploy\scripts\install.ps1
   ```
3. El script:
   - Detecta tu IP Ethernet local (ejemplo `192.168.1.100`).
   - Genera secretos criptográficos locales en `deploy\.env` (sin valores fijos en el código).
   - Abre los puertos internos en el Firewall de Windows únicamente para el perfil de red privada.
   - Registra la tarea programada `ZY_TALK_LOCAL_AutoStart` para iniciar al encender el PC.
   - Levanta PostgreSQL, Redis, MinIO, LiveKit, Coturn, Backend y Nginx.

## Primer acceso administrativo
- Abre en cualquier navegador de la red local: `http://192.168.1.100:8080`
- En la pestaña **Panel Admin**, reclama tu contraseña maestra inicial o define `ZY_ADMIN_PASSCODE` en `.env`.
