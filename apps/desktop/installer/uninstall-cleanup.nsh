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
