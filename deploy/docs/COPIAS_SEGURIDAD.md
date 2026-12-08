# Guía de Copias de Seguridad y Restauración Local

## Respaldo desde el Panel Web
1. Accede al **Panel Admin -> Almacenamiento y Respaldos**.
2. Pulsa **Crear copia de seguridad** para generar un archivo JSON completo en `data/backups/`.
3. Descarga el respaldo a un disco USB o NAS local, o restaura directamente desde la lista.

## Respaldo completo en Windows Server (PostgreSQL + Archivos)
Ejecuta:
```powershell
.\deploy\scripts\backup.ps1
```
Para restaurar:
```powershell
.\deploy\scripts\restore.ps1 -BackupZipPath "C:\zytalk-local\backups\zytalk-full-YYYYMMDD-HHMMSS.zip"
```
