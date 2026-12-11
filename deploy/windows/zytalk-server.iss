#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\artifacts\ZY-TALK-LOCAL-SERVER"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\artifacts"
#endif

#define AppName "ZY TALK LOCAL Server"
#define AppPublisher "Ilustre"

[Setup]
AppId={{B16C02EE-0816-44F8-9E69-3A12C8A54B8C}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\ZY TALK LOCAL Server
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename=ZY-TALK-LOCAL-SERVER-Setup-{#AppVersion}-x64
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
RestartApplications=no
Uninstallable=yes
SetupLogging=yes
InfoBeforeFile={#SourceDir}\LEEME-INSTALACION.txt

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Abrir ZY TALK LOCAL"; Filename: "http://127.0.0.1"
Name: "{group}\Panel administrativo"; Filename: "http://127.0.0.1:8080"
Name: "{group}\Guía de instalación"; Filename: "{app}\LEEME-INSTALACION.txt"

[UninstallRun]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\deploy\scripts\uninstall.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "ZYTalkStopServer"

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  PowerShellExe: String;
  ScriptPath: String;
  Params: String;
begin
  if CurStep = ssPostInstall then
  begin
    PowerShellExe := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
    ScriptPath := ExpandConstant('{app}\deploy\scripts\install-wrapper.ps1');
    Params := '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + ScriptPath + '"';

    if not Exec(PowerShellExe, Params, ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    begin
      MsgBox('No se pudo iniciar la configuración automática del servidor.', mbError, MB_OK);
      Abort;
    end;

    if ResultCode <> 0 then
    begin
      MsgBox(
        'ZY TALK LOCAL no pudo terminar la instalación del servidor.' + #13#10 + #13#10 +
        'Comprueba que Docker Desktop esté instalado y abierto, con el motor iniciado.' + #13#10 +
        'Registro de instalación: C:\ProgramData\ZY TALK LOCAL Server\logs\instalacion.log',
        mbError, MB_OK
      );
      Abort;
    end;
  end;
end;
