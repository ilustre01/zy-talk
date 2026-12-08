$ErrorActionPreference = "Stop"
$DeployDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $DeployDir ".env"

Write-Host "Iniciando servicios locales ZY TALK LOCAL..." -ForegroundColor Green
Push-Location $DeployDir
docker compose --env-file $EnvFile up -d
Pop-Location
& (Join-Path $PSScriptRoot "health-check.ps1")
