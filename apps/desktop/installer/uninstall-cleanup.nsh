!include WinVer.nsh
!include x64.nsh

; Block installation on unsupported systems before the wizard opens. The app ships
; Electron 45, which needs Windows 10 or newer (Electron 23 dropped Windows 7/8/8.1),
; and the build is x64 only.
!macro customInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "VYAPARA membutuhkan Windows 10 atau lebih baru (64-bit).$\r$\n$\r$\nWindows di komputer ini tidak didukung (Windows 7, 8 dan 8.1 tidak bisa menjalankan aplikasi ini).$\r$\nSilakan upgrade ke Windows 10 atau Windows 11, lalu jalankan installer ini lagi." /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "VYAPARA membutuhkan Windows 64-bit.$\r$\n$\r$\nKomputer ini menjalankan Windows 32-bit, yang tidak didukung." /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
!macroend

; Extra cleanup on uninstall (not on auto-update). Roaming app data
; (%APPDATA%\VYAPARA and %APPDATA%\vyapara-desktop-app: database, device identity,
; license, session token, sync credentials, branding) is removed by
; electron-builder's deleteAppDataOnUninstall. The separate
; %LOCALAPPDATA%\VYAPARA-License folder is intentionally retained so reinstalling
; on this device can restore its license and device identity without the serial.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetShellVarContext current
    RMDir /r "$LOCALAPPDATA\vyapara-desktop-app-updater"
    RMDir /r "$LOCALAPPDATA\VYAPARA"
    RMDir /r "$LOCALAPPDATA\vyapara-desktop-app"
    RMDir /r "$APPDATA\VYAPARA"
    RMDir /r "$APPDATA\vyapara-desktop-app"
    SetShellVarContext all
  ${endIf}
!macroend
