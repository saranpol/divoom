; Windows installer for BTC Times Gate (Inno Setup 6).
; Built by .github/workflows/release.yml:
;   iscc /DAppVersion=1.0.2 /DSourceDir=..\dist\BTC-Times-Gate-v1.0.2-windows-x64 packaging\installer.iss
; Installs per user (no admin prompt) into %LOCALAPPDATA%\Programs\BTC Times Gate.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #error Pass /DSourceDir=<portable build folder>
#endif

[Setup]
AppId={{6F1D2B9E-4C1A-4E8B-9B7A-21B7C0D1E0A1}
AppName=BTC Times Gate
AppVersion={#AppVersion}
AppVerName=BTC Times Gate {#AppVersion}
AppPublisher=BTC Times Gate (open source)
AppPublisherURL=https://github.com/saranpol/divoom
AppSupportURL=https://github.com/saranpol/divoom/blob/main/docs/INSTALL.md
AppUpdatesURL=https://github.com/saranpol/divoom/releases
DefaultDirName={localappdata}\Programs\BTC Times Gate
DefaultGroupName=BTC Times Gate
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=BTC-Times-Gate-Setup-v{#AppVersion}
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\icon.ico
UninstallDisplayName=BTC Times Gate
LicenseFile=..\LICENSE
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=force

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts:"
Name: "autostart"; Description: "Start automatically when I sign in to Windows (recommended)"; GroupDescription: "Startup:"

[Files]
Source: "{#SourceDir}\node\*"; DestDir: "{app}\node"; Flags: ignoreversion recursesubdirs
Source: "{#SourceDir}\app\*"; DestDir: "{app}\app"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceDir}\launcher.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\stop.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\README.txt"; DestDir: "{app}"; Flags: ignoreversion isreadme
Source: "icon.ico"; DestDir: "{app}"; Flags: ignoreversion

[Dirs]
; settings.json and log.txt live here; kept on upgrade
Name: "{app}\data"

[Icons]
Name: "{group}\BTC Times Gate"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\launcher.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Comment: "Bitcoin price on your Divoom Times Gate"
Name: "{group}\Stop BTC Times Gate"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\stop.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"
Name: "{group}\Install guide"; Filename: "https://github.com/saranpol/divoom/blob/main/docs/INSTALL.md"
Name: "{group}\Uninstall BTC Times Gate"; Filename: "{uninstallexe}"
Name: "{autodesktop}\BTC Times Gate"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\launcher.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "BTC Times Gate"; ValueData: """{sys}\wscript.exe"" ""{app}\launcher.vbs"" /background"; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\launcher.vbs"""; Description: "Open BTC Times Gate now"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\stop.vbs"" /quiet"; Flags: runhidden waituntilterminated; RunOnceId: "StopApp"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\app"
Type: files; Name: "{app}\data\log.txt"

[Code]
// Stop a running copy before files are replaced (upgrades).
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  rc: Integer;
  stopper: String;
begin
  stopper := ExpandConstant('{app}\stop.vbs');
  if FileExists(stopper) then
    Exec(ExpandConstant('{sys}\wscript.exe'), '"' + stopper + '" /quiet', '', SW_HIDE, ewWaitUntilTerminated, rc);
  Result := '';
end;
