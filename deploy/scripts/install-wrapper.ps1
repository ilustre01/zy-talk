$ErrorActionPreference = "Stop"

$logDirectory = Join-Path $env:ProgramData "ZY TALK LOCAL Server\logs"
New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
$logPath = Join-Path $logDirectory "instalacion.log"
$transcriptStarted = $false

try {
    Start-Transcript -Path $logPath -Append | Out-Null
    $transcriptStarted = $true

    Write-Host "=== ZY TALK LOCAL — Configuración automática ===" -ForegroundColor Green
    $installer = Join-Path $PSScriptRoot "install.ps1"
    if (-not (Test-Path $installer)) {
        throw "No se encontró el script principal: $installer"
    }

    & $installer

    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "El instalador del servidor terminó con código $LASTEXITCODE."
    }

    Write-Host "Instalación del servidor completada."
    if ($transcriptStarted) {
        Stop-Transcript | Out-Null
        $transcriptStarted = $false
    }
    exit 0
}
catch {
    Write-Host ("ERROR: " + $_.Exception.Message) -ForegroundColor Red
    if ($transcriptStarted) {
        try { Stop-Transcript | Out-Null } catch {}
    }
    exit 1
}
