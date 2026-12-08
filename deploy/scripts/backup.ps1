$ErrorActionPreference = "Stop"
$DeployDir = Split-Path -Parent $PSScriptRoot
$BackupRoot = Join-Path (Split-Path -Parent $DeployDir) "backups"
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null

$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$OutSql = Join-Path $BackupRoot "zytalk-pg-$Stamp.sql"
$OutZip = Join-Path $BackupRoot "zytalk-full-$Stamp.zip"

Write-Host "Generando respaldo de PostgreSQL local..." -ForegroundColor Cyan
docker exec zytalk_postgres pg_dump -U zytalk zytalk_local > $OutSql

Write-Host "Empaquetando archivos subidos y respaldo SQL en $OutZip..." -ForegroundColor Cyan
$DataUploads = Join-Path (Split-Path -Parent $DeployDir) "data\uploads"
if (Test-Path $DataUploads) {
  Compress-Archive -Path $OutSql, $DataUploads -DestinationPath $OutZip -Force
} else {
  Compress-Archive -Path $OutSql -DestinationPath $OutZip -Force
}
Remove-Item $OutSql -Force

Write-Host "Copia de seguridad completada: $OutZip" -ForegroundColor Green
