Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32

!include "MUI2.nsh"
!ifndef APP_SOURCE
  !define APP_SOURCE "dist/win-unpacked"
!endif
!ifndef OUTPUT_FILE
  !define OUTPUT_FILE "dist/KawaiiManga-Setup-1.0.20-x64.exe"
!endif

Name "KawaiiManga"
OutFile "${OUTPUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\KawaiiManga"
InstallDirRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "InstallLocation"
BrandingText "KawaiiManga para Windows"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\KawaiiManga.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir KawaiiManga"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

Section "Instalar KawaiiManga" SEC_MAIN
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${APP_SOURCE}\*"
  CreateDirectory "$SMPROGRAMS\KawaiiManga"
  CreateShortcut "$SMPROGRAMS\KawaiiManga\KawaiiManga.lnk" "$INSTDIR\KawaiiManga.exe"
  CreateShortcut "$DESKTOP\KawaiiManga.lnk" "$INSTDIR\KawaiiManga.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "DisplayName" "KawaiiManga"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "DisplayVersion" "1.0.20"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "Publisher" "KawaiiManga"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\KawaiiManga.lnk"
  Delete "$SMPROGRAMS\KawaiiManga\KawaiiManga.lnk"
  RMDir "$SMPROGRAMS\KawaiiManga"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KawaiiManga"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR"
SectionEnd
