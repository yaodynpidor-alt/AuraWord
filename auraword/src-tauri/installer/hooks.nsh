; AuraWord Windows NSIS Installer & Uninstaller Hooks (Tauri v2)
; - Creates Start Menu and Desktop shortcuts safely on install/upgrade
; - Writes clean Add/Remove Programs metadata for current user
; - Preserves user documents, AutoRecover, templates and settings by default on uninstall
; - Prompts explicitly before removing app data (default = NO / preserve)

!macro NSIS_HOOK_POSTINSTALL
  ; Shortcuts (overwritten cleanly on upgrade without touching user documents)
  CreateDirectory "$SMPROGRAMS\AuraWord"
  CreateShortCut "$SMPROGRAMS\AuraWord\AuraWord.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  CreateShortCut "$DESKTOP\AuraWord.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0

  ; Uninstall registry metadata (per-user scope)
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "Publisher" "AuraWord Project"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoRepair" 1
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Politely warn if AuraWord is still running before files are removed
  nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | find /I "${MAINBINARYNAME}.exe"'
  Pop $0
  ${If} $0 == 0
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "AuraWord appears to be running. Please close it before continuing uninstall." IDOK +2
    Abort
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Remove shortcuts created by installer
  Delete "$DESKTOP\AuraWord.lnk"
  Delete "$SMPROGRAMS\AuraWord\AuraWord.lnk"
  RMDir "$SMPROGRAMS\AuraWord"

  ; Clean up installer-owned registry metadata
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"

  ; Preserve user documents, AutoRecover, templates and settings by default.
  ; Ask explicitly with default = NO (MB_DEFBUTTON2).
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Remove AuraWord local settings and AutoRecover cache?$\r$\nYour saved .docx documents will NOT be deleted." IDYES aw_remove_appdata IDNO aw_keep_appdata
  aw_remove_appdata:
    RMDir /r "$APPDATA\app.auraword.desktop"
    RMDir /r "$LOCALAPPDATA\app.auraword.desktop"
  aw_keep_appdata:
!macroend
