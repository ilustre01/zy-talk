$ErrorActionPreference = "Stop"
$DeployDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $DeployDir ".env"

Write-Host "Deteniendo servicios locales ZY TALK LOCAL..." -ForegroundColor Yellow
Push-Location $DeployDir
docker compose --env-file $EnvFile down
Pop-Location
Write-Host "Servicios detenidos correctamente." -ForegroundColor Green
