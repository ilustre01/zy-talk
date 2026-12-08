#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Instalador automático de ZY TALK LOCAL para Windows Server / PC LAN.
#>
$ErrorActionPreference = "Stop"

Write-Host "=== ZY TALK LOCAL — Instalador de Servidor LAN ===" -ForegroundColor Green

$DeployDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $DeployDir ".env"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Error "Docker Desktop no está instalado. Instálalo antes de continuar."
  exit 1
}

function New-RandomSecret([int]$Bytes = 24) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $buf = New-Object byte[] $Bytes
  $rng.GetBytes($buf)
  return ([BitConverter]::ToString($buf) -replace '-', '').ToLower()
}

if (-not (Test-Path $EnvFile)) {
  $LanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notlike "*Loopback*" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1).IPAddress
  if (-not $LanIp) { $LanIp = "192.168.1.100" }

  $PgPass = New-RandomSecret 18
  $RedisPass = New-RandomSecret 18
  $MinioPass = New-RandomSecret 18
  $TokenSecret = New-RandomSecret 32
  $LkKey = "ZYLK$(New-RandomSecret 6)"
  $LkSecret = New-RandomSecret 24

  @"
POSTGRES_PASSWORD=$PgPass
REDIS_PASSWORD=$RedisPass
MINIO_ROOT_USER=zytalkadmin
MINIO_ROOT_PASSWORD=$MinioPass
ZY_SERVER_NAME=ZY-TALK-LAN-01
ZY_LOCAL_IP=$LanIp
ZY_TOKEN_SECRET=$TokenSecret
ZY_LIVEKIT_API_KEY=$LkKey
ZY_LIVEKIT_API_SECRET=$LkSecret
"@ | Set-Content -Path $EnvFile -Encoding UTF8

  Write-Host "Archivo .env local generado con secretos aleatorios en $EnvFile (IP detectada: $LanIp)" -ForegroundColor Cyan
}

Write-Host "Configurando reglas de Firewall de Windows para la red local (LAN)..."
$Ports = @(80, 443, 3000, 3478, 7880, 7881, 8080)
foreach ($P in $Ports) {
  New-NetFirewallRule -DisplayName "ZY TALK LOCAL TCP $P" -Direction Inbound -Protocol TCP -LocalPort $P -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null
}
New-NetFirewallRule -DisplayName "ZY TALK LOCAL UDP 3478" -Direction Inbound -Protocol UDP -LocalPort 3478 -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null
New-NetFirewallRule -DisplayName "ZY TALK LOCAL UDP RTC" -Direction Inbound -Protocol UDP -LocalPort 50000-50200 -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null

Write-Host "Registrando inicio automático al encender Windows..."
$StartScript = Join-Path $PSScriptRoot "start.ps1"
$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$StartScript`""
$Trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName "ZY_TALK_LOCAL_AutoStart" -Action $Action -Trigger $Trigger -RunLevel Highest -Force | Out-Null

Write-Host "Construyendo e iniciando contenedores locales..."
Push-Location $DeployDir
docker compose --env-file $EnvFile up -d --build
Pop-Location

Write-Host "Instalación completada. Accede desde la LAN a http://$LanIp y panel admin en http://$($LanIp):8080" -ForegroundColor Green
