$ErrorActionPreference = "SilentlyContinue"
Write-Host "=== Verificación de Salud ZY TALK LOCAL (LAN) ===" -ForegroundColor Cyan

docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

try {
  $Info = Invoke-RestMethod -Uri "http://127.0.0.1:80/api/server/info" -TimeoutSec 4
  Write-Host "API Local OK | Servidor: $($Info.serverName) | IP LAN: $($Info.localIp) | Usuarios: $($Info.registeredUsers)/$($Info.maxCapacityUsers)" -ForegroundColor Green
} catch {
  Write-Host "ADVERTENCIA: El endpoint HTTP local no respondió en el puerto 80." -ForegroundColor Red
}

$Listeners = Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in @(80, 3000, 7880, 8080) }
$Listeners | Select-Object LocalAddress, LocalPort, OwningProcess | Format-Table -AutoSize
