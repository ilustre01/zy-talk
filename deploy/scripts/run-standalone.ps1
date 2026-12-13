$ErrorActionPreference = "Stop"

$AppRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$DataRoot = Join-Path $env:ProgramData "ZY TALK LOCAL"
$LogDirectory = Join-Path $DataRoot "logs"
$DataDirectory = Join-Path $DataRoot "data"
$ConfigFile = Join-Path $DataRoot ".env"
$NodeExe = Join-Path $AppRoot "runtime\node.exe"
$ServerEntry = Join-Path $AppRoot "server.cjs"

New-Item -ItemType Directory -Force -Path $LogDirectory, $DataDirectory | Out-Null
$env:NODE_ENV = "production"
$env:ZY_STANDALONE = "1"
$env:PORT = "3000"
$env:ADMIN_PORT = "8080"
$env:ZY_CONFIG_FILE = $ConfigFile
$env:ZY_DATA_DIR = $DataDirectory

if (-not (Test-Path $NodeExe)) { throw "No se encontró el runtime integrado: $NodeExe" }
if (-not (Test-Path $ServerEntry)) { throw "No se encontró el servidor compilado: $ServerEntry" }
if (-not (Test-Path $ConfigFile)) { throw "No se encontró la configuración persistente: $ConfigFile" }

Set-Location $AppRoot
$LogFile = Join-Path $LogDirectory "server.log"
"[$(Get-Date -Format s)] Iniciando ZY TALK LOCAL standalone..." | Out-File -FilePath $LogFile -Append -Encoding utf8
& $NodeExe $ServerEntry *>> $LogFile
$exitCode = $LASTEXITCODE
"[$(Get-Date -Format s)] El servidor terminó con código $exitCode." | Out-File -FilePath $LogFile -Append -Encoding utf8
exit $exitCode
