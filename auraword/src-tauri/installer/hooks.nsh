; AuraWord Windows NSIS Installer & Uninstaller Hooks (Tauri v2)
; Default per-user install location (Tauri NSIS currentUser): %LOCALAPPDATA%\Programs\AuraWord
; - Creates Start Menu and Desktop shortcuts safely on install/upgrade
; - Does NOT duplicate Tauri-managed Uninstall registry keys (only supplements InstallLocation/NoModify/NoRepair)
; - Loops running-process guard on uninstall so uninstall never proceeds while AuraWord is active
; - Preserves user documents, AutoRecover, templates and settings by default on uninstall (MB_DEFBUTTON2 = NO)

!macro NSIS_HOOK_PREINSTALL
  ; Guard against overwriting an active executable during install/upgrade
  aw_preinst_check:
    nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | find /I "${MAINBINARYNAME}.exe"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "AuraWord is currently running. Please close AuraWord and click Retry to continue installation." IDRETRY aw_preinst_check IDCANCEL aw_preinst_abort
      aw_preinst_abort:
        Abort
    ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Shortcuts (overwritten cleanly on upgrade without touching user documents)
  CreateDirectory "$SMPROGRAMS\AuraWord"
  CreateShortCut "$SMPROGRAMS\AuraWord\AuraWord.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  CreateShortCut "$DESKTOP\AuraWord.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0

  ; Supplement Tauri's per-user Uninstall metadata without clobbering UninstallString/DisplayIcon
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoRepair" 1
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Block uninstall until AuraWord exits cleanly (never continue while the binary is still running)
  aw_preuninst_check:
    nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | find /I "${MAINBINARYNAME}.exe"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "AuraWord is currently running. Please close it and click Retry to uninstall." IDRETRY aw_preuninst_check IDCANCEL aw_preuninst_abort
      aw_preuninst_abort:
        Abort
    ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Remove shortcuts created by installer
  Delete "$DESKTOP\AuraWord.lnk"
  Delete "$SMPROGRAMS\AuraWord\AuraWord.lnk"
  RMDir "$SMPROGRAMS\AuraWord"

  ; Always clean namespaced app-owned temporary directories only (never broad $TEMP or $DOCUMENTS)
  RMDir /r "$LOCALAPPDATA\app.auraword.desktop\Temp"
  RMDir /r "$TEMP\AuraWord"

  ; Preserve user documents, AutoRecover, templates and settings by default.
  ; Ask explicitly with default = NO (MB_DEFBUTTON2) when invoked via default Tauri template.
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Remove AuraWord local settings and AutoRecover cache?$\r$\nYour saved .docx documents will NOT be deleted." IDYES aw_remove_appdata IDNO aw_keep_appdata
  aw_remove_appdata:
    RMDir /r "$APPDATA\app.auraword.desktop"
    RMDir /r "$LOCALAPPDATA\app.auraword.desktop"
  aw_keep_appdata:
!macroend

