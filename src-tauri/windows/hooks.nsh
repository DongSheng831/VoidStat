!macro NSIS_HOOK_PREINSTALL
  ; Stop any running tray/background instance before upgrading files
  nsExec::ExecToLog 'taskkill /F /T /IM VoidStat.exe'
  Sleep 400
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Force-stop background tray process & WebView2 children so uninstall never gets locked
  nsExec::ExecToLog 'taskkill /F /T /IM VoidStat.exe'
  Sleep 500
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Remove WebView2 user data, cache, and any leftover installation directory cleanly
  RMDir /r "$LOCALAPPDATA\com.voidstat.app"
  RMDir /r "$APPDATA\com.voidstat.app"
  RMDir /r "$INSTDIR"
!macroend
