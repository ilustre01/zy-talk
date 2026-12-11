$ErrorActionPreference = "Stop"
$DeployDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $DeployDir ".env"

Write-Host "Iniciando servicios locales ZY TALK LOCAL..." -ForegroundColor Green

if (-not (Test-Path $EnvFile)) {
  throw "No se encontró deploy/.env. Ejecuta primero install.ps1 como administrador."
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "Docker Desktop no está disponible. Inicia Docker Desktop y vuelve a intentarlo."
}

# Docker Desktop may start after the Windows scheduled task runs. Wait for
# the engine instead of failing the autostart task immediately.
$engineReady = $false
for ($attempt = 1; $attempt -le 40; $attempt++) {
  & docker info --format '{{.ServerVersion}}' *> $null
  if ($LASTEXITCODE -eq 0) {
    $engineReady = $true
    break
  }
  Start-Sleep -Seconds 3
}
if (-not $engineReady) {
  throw "El motor Docker no respondió después de 120 segundos. Abre Docker Desktop y ejecuta deploy/scripts/start.ps1."
}

Push-Location $DeployDir
try {
  & docker compose --env-file $EnvFile up -d
  if ($LASTEXITCODE -ne 0) {
    throw "No se pudieron iniciar los contenedores de ZY TALK LOCAL."
  }
} finally {
  Pop-Location
}

& (Join-Path $PSScriptRoot "health-check.ps1")
