#Requires -RunAsAdministrator
# Instala ZY TALK LOCAL Server en Docker Desktop para una red local.
$ErrorActionPreference = "Stop"

Write-Host "=== ZY TALK LOCAL — Instalador de Servidor LAN ===" -ForegroundColor Green

$DeployDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $DeployDir ".env"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "Docker Desktop no está instalado. Instálalo y vuelve a ejecutar este instalador."
}

docker compose version | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "Docker Compose no está disponible. Actualiza o repara Docker Desktop."
}

Write-Host "Comprobando que el motor Docker está iniciado..."
$dockerInfo = & docker info --format '{{.ServerVersion}}' 2>$null
if ($LASTEXITCODE -ne 0 -or -not $dockerInfo) {
  throw "Docker está instalado, pero su motor no está iniciado. Abre Docker Desktop, espera a que indique Engine running y vuelve a ejecutar."
}

function New-RandomSecret([int]$Bytes = 24) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $buf = New-Object byte[] $Bytes
  $rng.GetBytes($buf)
  return ([BitConverter]::ToString($buf) -replace '-', '').ToLowerInvariant()
}

function Get-PrimaryLanIp {
  $defaultRoute = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
    Sort-Object RouteMetric |
    Select-Object -First 1

  if ($defaultRoute) {
    $candidate = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $defaultRoute.InterfaceIndex -ErrorAction SilentlyContinue |
      Where-Object {
        $_.IPAddress -ne "127.0.0.1" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.AddressState -eq "Preferred"
      } |
      Select-Object -First 1
    if ($candidate) { return $candidate.IPAddress }
  }

  $fallback = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -ne "127.0.0.1" -and
      $_.IPAddress -notlike "169.254.*" -and
      $_.AddressState -eq "Preferred"
    } |
    Select-Object -First 1
  if ($fallback) { return $fallback.IPAddress }
  return "192.168.1.100"
}

if (-not (Test-Path $EnvFile)) {
  $LanIp = Get-PrimaryLanIp
  $PgPass = New-RandomSecret 18
  $RedisPass = New-RandomSecret 18
  $MinioPass = New-RandomSecret 18
  $TokenSecret = New-RandomSecret 32
  $LkKey = "ZYLK$(New-RandomSecret 6)"
  $LkSecret = New-RandomSecret 24

  $envContent = @"
POSTGRES_PASSWORD=$PgPass
REDIS_PASSWORD=$RedisPass
MINIO_ROOT_USER=zytalkadmin
MINIO_ROOT_PASSWORD=$MinioPass
ZY_SERVER_NAME=ZY-TALK-LAN-01
ZY_LOCAL_IP=$LanIp
ZY_TOKEN_SECRET=$TokenSecret
ZY_LIVEKIT_API_KEY=$LkKey
ZY_LIVEKIT_API_SECRET=$LkSecret
"@
  Set-Content -Path $EnvFile -Value $envContent -Encoding ASCII
  Write-Host "Archivo .env generado con secretos aleatorios. IP LAN detectada: $LanIp" -ForegroundColor Cyan
} else {
  $ipLine = Get-Content $EnvFile | Where-Object { $_ -match '^ZY_LOCAL_IP=' } | Select-Object -First 1
  if ($ipLine) { $LanIp = ($ipLine -split '=', 2)[1].Trim().Trim('"') }
  if (-not $LanIp) { $LanIp = Get-PrimaryLanIp }
  Write-Host "Se conservará la configuración existente de $EnvFile." -ForegroundColor Cyan
}

Write-Host "Configurando reglas del Firewall para redes privadas..."
$Ports = @(80, 443, 3000, 3478, 7880, 7881, 8080)
foreach ($P in $Ports) {
  New-NetFirewallRule -DisplayName "ZY TALK LOCAL TCP $P" -Direction Inbound -Protocol TCP -LocalPort $P -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null
}
New-NetFirewallRule -DisplayName "ZY TALK LOCAL UDP 3478" -Direction Inbound -Protocol UDP -LocalPort 3478 -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null
New-NetFirewallRule -DisplayName "ZY TALK LOCAL UDP RTC" -Direction Inbound -Protocol UDP -LocalPort 50000-50200 -Action Allow -Profile Private -ErrorAction SilentlyContinue | Out-Null

Push-Location $DeployDir
try {
  Write-Host "Validando configuración de Docker Compose..."
  & docker compose --env-file $EnvFile config --quiet
  if ($LASTEXITCODE -ne 0) { throw "La configuración de Docker Compose no es válida. Revisa deploy/.env." }

  Write-Host "Construyendo e iniciando el servidor y sus servicios..."
  & docker compose --env-file $EnvFile up -d --build
  if ($LASTEXITCODE -ne 0) { throw "Docker Compose no pudo iniciar todos los servicios. Revisa con: docker compose logs --tail=100" }
} finally {
  Pop-Location
}

Write-Host "Registrando inicio automático al encender Windows..."
$StartScript = Join-Path $PSScriptRoot "start.ps1"
$ActionArgs = '-NoProfile -ExecutionPolicy Bypass -File "' + $StartScript + '"'
$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $ActionArgs
$Trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName "ZY_TALK_LOCAL_AutoStart" -Action $Action -Trigger $Trigger -RunLevel Highest -Force | Out-Null

Write-Host "Servidor ZY TALK LOCAL instalado." -ForegroundColor Green
Write-Host "Acceso desde este PC: http://127.0.0.1"
Write-Host ("Acceso LAN: http://{0}" -f $LanIp)
Write-Host ("Panel administrativo: http://{0}:8080" -f $LanIp)
Write-Host "La base de estado del servidor se conserva en el volumen Docker zytalk_data."
