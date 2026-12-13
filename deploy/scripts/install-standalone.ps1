#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"

$AppRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$ProgramDataRoot = Join-Path $env:ProgramData "ZY TALK LOCAL"
$DataRoot = Join-Path $ProgramDataRoot "data"
$LogRoot = Join-Path $ProgramDataRoot "logs"
$ConfigFile = Join-Path $ProgramDataRoot ".env"
$TaskName = "ZY_TALK_LOCAL_Standalone"
$RunScript = Join-Path $PSScriptRoot "run-standalone.ps1"
$NodeExe = Join-Path $AppRoot "runtime\node.exe"

Write-Host "=== ZY TALK LOCAL — Instalación independiente ===" -ForegroundColor Green
if (-not (Test-Path $NodeExe)) { throw "No se encuentra el runtime Node.js incluido en el instalador." }
if (-not (Test-Path (Join-Path $AppRoot "server.mjs"))) { throw "No se encuentra el servidor compilado." }
if (-not (Test-Path (Join-Path $AppRoot "dist\index.html"))) { throw "No se encuentra la interfaz web compilada." }

New-Item -ItemType Directory -Force -Path $DataRoot, $LogRoot | Out-Null

function New-Secret([int]$Bytes = 32) {
    $buffer = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
    return ([BitConverter]::ToString($buffer) -replace "-", "").ToLowerInvariant()
}

function Get-PrimaryLanIp {
    $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
        Sort-Object RouteMetric |
        Select-Object -First 1
    if ($route) {
        $address = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" -and $_.AddressState -eq "Preferred" } |
            Select-Object -First 1
        if ($address) { return $address.IPAddress }
    }
    $fallback = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" -and $_.AddressState -eq "Preferred" } |
        Select-Object -First 1
    if ($fallback) { return $fallback.IPAddress }
    return "127.0.0.1"
}

# Keep configuration and data across upgrades. Do not overwrite existing secrets.
if (-not (Test-Path $ConfigFile)) {
    $lanIp = Get-PrimaryLanIp
    @(
        "ZY_TOKEN_SECRET=$(New-Secret 48)"
        "ZY_SERVER_NAME=ZY-TALK-LAN-01"
        "ZY_LOCAL_IP=$lanIp"
        "ZY_MAX_UPLOAD_MB=100"
    ) | Set-Content -Path $ConfigFile -Encoding ASCII
    Write-Host "Configuración segura creada. IP LAN detectada: $lanIp" -ForegroundColor Cyan
}

# One-time migration of an older local data folder, if one is present beside the app.
$legacyData = Join-Path $AppRoot "data"
if ((Test-Path $legacyData) -and -not (Test-Path (Join-Path $DataRoot "zytalk-db.json"))) {
    Copy-Item -Path (Join-Path $legacyData "*") -Destination $DataRoot -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host "Configurando Firewall solo para redes privadas..."
$ruleNames = @(
    "ZY TALK LOCAL Standalone TCP 3000",
    "ZY TALK LOCAL Standalone TCP 8080",
    "ZY TALK LOCAL Standalone UDP Discovery",
    "ZY TALK LOCAL Standalone WebRTC"
)
foreach ($name in $ruleNames) {
    Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
}
New-NetFirewallRule -DisplayName $ruleNames[0] -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -Profile Private | Out-Null
New-NetFirewallRule -DisplayName $ruleNames[1] -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 -Profile Private | Out-Null
New-NetFirewallRule -DisplayName $ruleNames[2] -Direction Inbound -Action Allow -Protocol UDP -LocalPort 41234 -RemoteAddress LocalSubnet -Profile Private | Out-Null
New-NetFirewallRule -DisplayName $ruleNames[3] -Direction Inbound -Action Allow -Program $NodeExe -Protocol UDP -RemoteAddress LocalSubnet -Profile Private | Out-Null

$powerShell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $RunScript + '"'
$action = New-ScheduledTaskAction -Execute $powerShell -Argument $arguments
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "Servidor independiente ZY TALK LOCAL" -Force | Out-Null

Write-Host "Iniciando servicio local..."
Start-ScheduledTask -TaskName $TaskName

$ready = $false
for ($i = 1; $i -le 60; $i++) {
    try {
        $response = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/server/info" -TimeoutSec 2
        if ($response) { $ready = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    $log = Join-Path $LogRoot "server.log"
    throw "El servidor no respondió en el puerto 3000. Revisa el registro: $log"
}

$ipLine = Get-Content $ConfigFile | Where-Object { $_ -match '^ZY_LOCAL_IP=' } | Select-Object -First 1
$lanIp = if ($ipLine) { ($ipLine -split '=', 2)[1].Trim() } else { Get-PrimaryLanIp }

Write-Host ""
Write-Host "ZY TALK LOCAL quedó instalado y activo." -ForegroundColor Green
Write-Host "Aplicación: http://$($lanIp):3000"
Write-Host "Panel:      http://$($lanIp):8080"
Write-Host "Este PC:    http://127.0.0.1:3000"
Write-Host "Los datos se guardan en: $DataRoot"
