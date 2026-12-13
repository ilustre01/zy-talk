#Requires -RunAsAdministrator
$ErrorActionPreference = "Continue"

$AppRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$NodeExe = Join-Path $AppRoot "runtime\node.exe"
$TaskName = "ZY_TALK_LOCAL_Standalone"

Write-Host "Deteniendo ZY TALK LOCAL..."
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

if (Get-Command Get-CimInstance -ErrorAction SilentlyContinue) {
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.ExecutablePath -eq $NodeExe -and $_.CommandLine -like "*server.mjs*" } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

$ruleNames = @(
    "ZY TALK LOCAL Standalone TCP 3000",
    "ZY TALK LOCAL Standalone TCP 8080",
    "ZY TALK LOCAL Standalone UDP Discovery",
    "ZY TALK LOCAL Standalone WebRTC"
)
foreach ($name in $ruleNames) {
    Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
}

Write-Host "El servidor y su inicio automático se han retirado."
Write-Host "Los datos de C:\ProgramData\ZY TALK LOCAL se conservan para no perder cuentas, mensajes ni archivos."
