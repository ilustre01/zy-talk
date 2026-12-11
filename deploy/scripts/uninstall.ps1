$ErrorActionPreference = "Continue"

Write-Host "Deteniendo ZY TALK LOCAL y retirando el inicio automático..."
$taskName = "ZY_TALK_LOCAL_AutoStart"
if (Get-Command Get-ScheduledTask -ErrorAction SilentlyContinue) {
    $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if ($task) {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    }
}

$deployDir = Join-Path $PSScriptRoot ".."
$envFile = Join-Path $deployDir ".env"
if ((Test-Path $envFile) -and (Get-Command docker -ErrorAction SilentlyContinue)) {
    Push-Location $deployDir
    try {
        & docker compose --env-file $envFile down --remove-orphans
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Docker no pudo detener todos los contenedores. Puedes cerrar Docker Desktop manualmente."
        }
    }
    finally {
        Pop-Location
    }
}

Write-Host "Desinstalación preparada. Los volúmenes de datos de Docker NO se eliminan.";
