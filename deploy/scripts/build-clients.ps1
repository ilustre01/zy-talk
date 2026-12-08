#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$FlutterDir = Join-Path $RepoRoot "clients/flutter_app"
$OutputDir = Join-Path $RepoRoot "artifacts"
$IssFile = Join-Path $RepoRoot "deploy/windows/zytalk-local.iss"

function Require-Command([string]$Name) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "No se encontró '$Name'. Instala las herramientas indicadas en deploy/docs/COMPILAR_APK_EXE.md."
  }
}

Require-Command "flutter"
Require-Command "python"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

Push-Location $FlutterDir
try {
  flutter doctor -v
  flutter create --no-pub --platforms=android,windows --org com.ilustre --project-name zytalk_local_client .
  python tool/prepare_android_manifest.py
  flutter pub get
  flutter build apk --release
  flutter build windows --release
} finally {
  Pop-Location
}

$Apk = Join-Path $FlutterDir "build/app/outputs/flutter-apk/app-release.apk"
$WindowsRelease = Join-Path $FlutterDir "build/windows/x64/runner/Release"
$Exe = Join-Path $WindowsRelease "zytalk_local_client.exe"
if (-not (Test-Path $Apk)) { throw "No se generó el APK esperado: $Apk" }
if (-not (Test-Path $Exe)) { throw "No se generó el ejecutable Windows esperado: $Exe" }

Copy-Item $Apk (Join-Path $OutputDir "ZY-TALK-LOCAL-Android.apk") -Force

$Iscc = Get-Command "ISCC.exe" -ErrorAction SilentlyContinue
if (-not $Iscc) {
  $ProgramFilesX86 = [Environment]::GetFolderPath("ProgramFilesX86")
  $ProgramFiles = [Environment]::GetFolderPath("ProgramFiles")
  $Candidates = @(
    (Join-Path $ProgramFilesX86 "Inno Setup 6\ISCC.exe"),
    (Join-Path $ProgramFilesX86 "Inno Setup 7\ISCC.exe"),
    (Join-Path $ProgramFiles "Inno Setup 6\ISCC.exe"),
    (Join-Path $ProgramFiles "Inno Setup 7\ISCC.exe")
  )
  $Found = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($Found) { $IsccPath = $Found } else { throw "Inno Setup no está instalado. Instálalo y vuelve a ejecutar el script." }
} else {
  $IsccPath = $Iscc.Source
}

& $IsccPath "/DSourceDir=$WindowsRelease" "/DOutputDir=$OutputDir" "/DAppVersion=1.0.0" $IssFile
if ($LASTEXITCODE -ne 0) { throw "Inno Setup terminó con código $LASTEXITCODE." }

$Setup = Join-Path $OutputDir "ZY-TALK-LOCAL-Setup-1.0.0-x64.exe"
if (-not (Test-Path $Setup)) { throw "No se encontró el instalador generado: $Setup" }

Write-Host "Compilación completada:" -ForegroundColor Green
Write-Host "APK: $OutputDir\ZY-TALK-LOCAL-Android.apk"
Write-Host "Windows: $Setup"
