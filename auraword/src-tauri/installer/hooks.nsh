; AuraWord Windows NSIS Installer & Uninstaller Hooks (Tauri v2)
; Single source of truth for registry, shortcuts, theme, and uninstall options lives in installer.nsi.
; This file provides only silent (hidden-window) running-process guards for install/upgrade and uninstall.

!macro NSIS_HOOK_PREINSTALL
  ; Guard against overwriting an active executable during install/upgrade (zero visible console window)
  aw_preinst_check:
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /C "$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | "$SYSDIR\find.exe" /I "${MAINBINARYNAME}.exe"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      IfSilent aw_preinst_abort
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "AuraWord сейчас запущен. Закройте приложение и нажмите «Повторить», чтобы продолжить установку." IDRETRY aw_preinst_check IDCANCEL aw_preinst_abort
      aw_preinst_abort:
        Abort
    ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Block uninstall until AuraWord exits cleanly (zero visible console window)
  aw_preuninst_check:
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /C "$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | "$SYSDIR\find.exe" /I "${MAINBINARYNAME}.exe"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      IfSilent aw_preuninst_abort
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "AuraWord сейчас запущен. Закройте приложение и нажмите «Повторить», чтобы продолжить удаление." IDRETRY aw_preuninst_check IDCANCEL aw_preuninst_abort
      aw_preuninst_abort:
        Abort
    ${EndIf}
!macroend
