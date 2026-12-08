param(
  [Parameter(Mandatory = $true)]
  [string]$BackupZipPath
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupZipPath)) {
  Write-Error "No existe el archivo de copia de seguridad: $BackupZipPath"
  exit 1
}

$TempDir = Join-Path $env:TEMP "zytalk-restore-$(Get-Date -Format 'yyyyMMddHHmmss')"
Expand-Archive -Path $BackupZipPath -DestinationPath $TempDir -Force

$SqlFile = Get-ChildItem -Path $TempDir -Filter "*.sql" | Select-Object -First 1
if ($SqlFile) {
  Write-Host "Restaurando base de datos PostgreSQL desde $($SqlFile.Name)..." -ForegroundColor Cyan
  Get-Content $SqlFile.FullName -Raw | docker exec -i zytalk_postgres psql -U zytalk -d zytalk_local
}

$UploadsSrc = Join-Path $TempDir "uploads"
if (Test-Path $UploadsSrc) {
  $DeployDir = Split-Path -Parent $PSScriptRoot
  $DestUploads = Join-Path (Split-Path -Parent $DeployDir) "data\uploads"
  New-Item -ItemType Directory -Force -Path $DestUploads | Out-Null
  Copy-Item -Path "$UploadsSrc\*" -Destination $DestUploads -Recurse -Force
}

Remove-Item $TempDir -Recurse -Force
Write-Host "Restauración completada con éxito." -ForegroundColor Green
