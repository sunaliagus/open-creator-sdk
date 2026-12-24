[Setup]
AppName=Open Creator Desktop
AppVersion=0.2.1
DefaultDirName={localappdata}\Programs\Open Creator
PrivilegesRequired=lowest
OutputDir=..\installers
OutputBaseFilename=OpenCreator-Windows-x64
Compression=lzma2/fast
ArchitecturesAllowed=x64compatible
[Files]
Source: "..\dist\OpenCreator\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs
[Icons]
Name: "{userprograms}\Open Creator"; Filename: "{app}\OpenCreator.exe"
