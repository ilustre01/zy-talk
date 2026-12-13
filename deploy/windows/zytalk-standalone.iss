#ifndef AppVersion
  #define AppVersion "1.1.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\artifacts\ZY-TALK-LOCAL-STANDALONE"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\artifacts"
#endif

#define AppName "ZY TALK LOCAL SERVER"
#define AppPublisher "Ilustre"

[Setup]
AppId={{A5F8B2C4-18D1-4E5F-9D1D-8E4C5C9C1A11}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\ZY TALK LOCAL SERVER
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename=ZY-TALK-LOCAL-SERVER-STANDALONE-Setup-{#AppVersion}-x64
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
Uninstallable=yes
SetupLogging=yes
InfoAfterFile={#SourceDir}\LEEME-INSTALACION.txt
CloseApplications=yes
RestartApplications=no

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Abrir ZY TALK LOCAL"; Filename: "http://127.0.0.1:3000"
Name: "{group}\Panel administrativo"; Filename: "http://127.0.0.1:8080"
Name: "{group}\Carpeta de datos"; Filename: "C:\ProgramData\ZY TALK LOCAL"

[UninstallRun]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\deploy\scripts\uninstall-standalone.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "ZYTalkStandaloneStop"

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
    ScriptPath := ExpandConstant('{app}\deploy\scripts\install-standalone.ps1');
    Params := '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + ScriptPath + '"';
    if not Exec(PowerShellExe, Params, ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    begin
      MsgBox('No se pudo iniciar la configuración del servidor ZY TALK LOCAL.', mbError, MB_OK);
      Abort;
    end;
    if ResultCode <> 0 then
    begin
      MsgBox('La instalación no pudo iniciar el servidor.' + #13#10 +
        'Consulta el registro en C:\ProgramData\ZY TALK LOCAL\logs\server.log.',
        mbError, MB_OK);
      Abort;
    end;
  end;
end;
