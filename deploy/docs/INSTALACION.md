# Instalación del servidor ZY TALK LOCAL en Windows

Este paquete es el **servidor**. No es el cliente de escritorio ni la APK Android.

## Requisitos

- Windows 10/11 de 64 bits.
- Docker Desktop instalado y abierto, con el motor Docker iniciado.
- WSL 2 habilitado en Docker Desktop.
- El PC conectado a la misma red local que los teléfonos, tablets y otros equipos.

Docker Desktop se instala por separado; no se incluye dentro del ZIP de ZY TALK LOCAL.

## Instalación desde el paquete del servidor

1. Descarga `ZY-TALK-LOCAL-SERVER.zip` desde el artefacto **zy-talk-windows-server** de GitHub Actions.
2. Extrae toda la carpeta `ZY-TALK-LOCAL-SERVER`, por ejemplo en `C:\ZY-TALK-LOCAL-SERVER`.
3. Abre PowerShell como **Administrador**.
4. Entra en la carpeta extraída y ejecuta:

   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass -Force
   .\deploy\scripts\install.ps1
   ```

5. El instalador comprueba Docker y Docker Compose, crea `deploy\.env` con secretos aleatorios, detecta la IP LAN, configura reglas del Firewall para redes privadas, construye los contenedores y registra el inicio automático de Windows.

No compartas el archivo `deploy\.env`: contiene las claves y contraseñas privadas del servidor.

## Acceso

Al terminar, el instalador muestra la dirección LAN detectada:

- Desde el propio PC: `http://127.0.0.1`
- Desde otro dispositivo de la misma red: `http://IP-LAN-DEL-SERVIDOR`
- Panel administrativo: `http://IP-LAN-DEL-SERVIDOR:8080`

Sustituye `IP-LAN-DEL-SERVIDOR` por la IP que muestre el instalador. El teléfono Android y el PC servidor deben estar conectados a la misma red local.

## Iniciar, detener y revisar

Desde la carpeta del servidor, en PowerShell como administrador:

```powershell
.\deploy\scripts\start.ps1
.\deploy\scripts\stop.ps1
.\deploy\scripts\health-check.ps1
```

Para consultar registros:

```powershell
cd .\deploy
docker compose --env-file .env logs --tail=100
```

## Datos y actualizaciones

El estado principal de la aplicación se guarda en el archivo `data/zytalk-db.json` dentro del volumen Docker `zytalk_data`. Las subcarpetas de subidas y respaldos usan sus volúmenes persistentes. **No uses `docker compose down -v` ni borres los volúmenes**, porque eliminarías los datos almacenados.

Para actualizar el servidor, conserva `deploy\.env`, extrae la nueva versión sobre la carpeta existente y vuelve a ejecutar:

```powershell
cd .\deploy
docker compose --env-file .env up -d --build
```

## Alcance actual

El backend guarda el estado de usuarios, conversaciones, sesiones y configuración en su almacén JSON local persistente. PostgreSQL, Redis y MinIO se incluyen en el conjunto de servicios Docker, pero no se debe interpretar que el backend ya ha migrado su almacenamiento principal a PostgreSQL.
