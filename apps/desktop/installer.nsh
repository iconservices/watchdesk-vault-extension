!macro customInit
    ${if} $installMode == "all"
        ${IfNot} ${UAC_IsAdmin}
            ShowWindow $HWNDPARENT ${SW_HIDE}
            !insertmacro UAC_RunElevated
            Quit
        ${endif}
    ${endif}
!macroend

# When the user is uninstalling the app, remove the auto-start registry entries
!macro customUnInstall
    ${ifNot} ${isUpdated}
        DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
        DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"

        DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "electron.app.${PRODUCT_NAME}"
        DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "electron.app.${PRODUCT_NAME}"
    ${endIf}
!macroend

# WatchDesk: an update keeps the shortcuts, and "WatchDesk Vault" and "WATCHDESK Vault" are the same
# file name to Windows, so they would keep the old spelling. Renaming a file to itself changes it.
!macro customInstall
    ${if} ${FileExists} "$newStartMenuLink"
        Rename "$newStartMenuLink" "$newStartMenuLink"
    ${endIf}
    ${if} ${FileExists} "$newDesktopLink"
        Rename "$newDesktopLink" "$newDesktopLink"
    ${endIf}
    ClearErrors
    System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend
