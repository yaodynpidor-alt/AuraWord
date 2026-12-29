; AuraWord Custom NSIS x64 Per-Machine GUI Installer & Uninstaller Template (Tauri v2)
; Built with MUI2 + nsDialogs (modern Fluent-styled graphical wizards, zero console windows).
; NOTE: Requires Windows + makensis (NSIS 3.x) for compilation; NOT compiled inside Linux CI.
;
; Per-machine x64 install location: %ProgramFiles%\AuraWord ($PROGRAMFILES64\AuraWord)
; Requires administrator privileges (RequestExecutionLevel admin) and writes 64-bit HKLM keys.
; User documents (.docx) and WebView2 Runtime are NEVER removed by uninstall.

Unicode true
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "WinMessages.nsh"

!ifndef PRODUCTNAME
  !define PRODUCTNAME "AuraWord"
!endif
!ifndef MAINBINARYNAME
  !define MAINBINARYNAME "auraword"
!endif
!ifndef VERSION
  !define VERSION "0.2.0"
!endif
!ifndef BUNDLEID
  !define BUNDLEID "app.auraword.desktop"
!endif
!ifndef PUBLISHER
  !define PUBLISHER "AuraWord Project"
!endif

; Brand palette (matches AuraWord Fluent UI: #f5f5f5, #ffffff, #0f6cbd, #242424, #616161, #e0e0e0)
!define AW_BG       0xF5F5F5
!define AW_CARD     0xFFFFFF
!define AW_ACCENT   0x0F6CBD
!define AW_INK      0x242424
!define AW_MUTED    0x616161
!define AW_BORDER   0xE0E0E0
!define WEBVIEW2_REG "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define WEBVIEW2_WOW "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define UNINST_KEY  "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
!define APP_REG_KEY "Software\${PUBLISHER}\${PRODUCTNAME}"

Name "${PRODUCTNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES64\${PRODUCTNAME}"
InstallDirRegKey HKLM "${APP_REG_KEY}" "InstallDir"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
ShowInstDetails nevershow
ShowUnInstDetails nevershow

; Branded GUI artwork (MUI2)
!define MUI_ICON "icons\icon.ico"
!define MUI_UNICON "icons\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "installer\header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "installer\uninstaller-header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "installer\sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "installer\sidebar.bmp"
!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_FINISHPAGE_TITLE_3LINES
!define MUI_HEADERIMAGE_RIGHT
!define MUI_ABORTWARNING
!define MUI_UNABORTWARNING

; Fonts
Var FontTitle
Var FontBody
Var FontSmall

; Installer state
Var HadPrevInstall
Var OptStartMenu
Var OptDesktop
Var OptAssocDocx
Var OptLaunchAfter
Var ChkStartMenu
Var ChkDesktop
Var ChkAssocDocx
Var ChkLaunchAfter
Var InstDialog

; Uninstaller state
Var UnOptCleanData
Var UnChkCleanData
Var UnDialog

; Include project hooks when provided (silent process guard)
!if /FileExists "installer\hooks.nsh"
  !include "installer\hooks.nsh"
!endif

; ---------------- Theme Styling Helpers ----------------
Function ApplyBrandTheme
  CreateFont $FontTitle "Segoe UI" 11 600
  CreateFont $FontBody "Segoe UI" 9 400
  CreateFont $FontSmall "Segoe UI" 8 400
  SetCtlColors $HWNDPARENT ${AW_INK} ${AW_BG}
FunctionEnd

Function un.ApplyBrandTheme
  CreateFont $FontTitle "Segoe UI" 11 600
  CreateFont $FontBody "Segoe UI" 9 400
  CreateFont $FontSmall "Segoe UI" 8 400
  SetCtlColors $HWNDPARENT ${AW_INK} ${AW_BG}
FunctionEnd

Function CheckWebView2Runtime
  StrCpy $0 ""
  ReadRegStr $0 HKLM "${WEBVIEW2_REG}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "${WEBVIEW2_WOW}" "pv"
  ${EndIf}
  ${If} $0 == ""
    ReadRegStr $0 HKCU "${WEBVIEW2_REG}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ${Unless} ${Silent}
      MessageBox MB_OK|MB_ICONINFORMATION "Для работы ${PRODUCTNAME} требуется Microsoft Edge WebView2 Runtime.$\r$\n$\r$\nУстановщик не изменяет системный компонент WebView2. Если приложение не запустится, установите Evergreen Runtime с сайта Microsoft."
    ${EndUnless}
  ${EndIf}
FunctionEnd

; ---------------- MUI2 Page Branding ----------------
!define MUI_PAGE_CUSTOMFUNCTION_SHOW StyleStandardPage
!insertmacro MUI_PAGE_WELCOME
!if /FileExists "..\..\LICENSE"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW StyleStandardPage
  !insertmacro MUI_PAGE_LICENSE "..\..\LICENSE"
!endif
!define MUI_PAGE_CUSTOMFUNCTION_SHOW StyleStandardPage
!insertmacro MUI_PAGE_DIRECTORY
Page custom InstallOptionsPageCreate InstallOptionsPageLeave
!define MUI_PAGE_CUSTOMFUNCTION_SHOW StyleStandardPage
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${MAINBINARYNAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить ${PRODUCTNAME}"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW StyleStandardPage
!insertmacro MUI_PAGE_FINISH

; ---------------- Uninstaller Wizard Pages ----------------
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.StyleStandardPage
!insertmacro MUI_UNPAGE_WELCOME
UninstPage custom un.CleanupOptionsPageCreate un.CleanupOptionsPageLeave
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.StyleStandardPage
!insertmacro MUI_UNPAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.StyleStandardPage
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"

Function StyleStandardPage
  SetCtlColors $HWNDPARENT ${AW_INK} ${AW_BG}
  FindWindow $0 "#32770" "" $HWNDPARENT
  ${If} $0 != 0
    SetCtlColors $0 ${AW_INK} ${AW_BG}
  ${EndIf}
FunctionEnd

Function un.StyleStandardPage
  SetCtlColors $HWNDPARENT ${AW_INK} ${AW_BG}
  FindWindow $0 "#32770" "" $HWNDPARENT
  ${If} $0 != 0
    SetCtlColors $0 ${AW_INK} ${AW_BG}
  ${EndIf}
FunctionEnd

; ---------------- Installer Init & Rollback ----------------
Function .onInit
  SetRegView 64
  SetShellVarContext all
  Call ApplyBrandTheme

  StrCpy $HadPrevInstall 0
  ReadRegStr $0 HKLM "${APP_REG_KEY}" "InstallDir"
  ${If} $0 != ""
    StrCpy $HadPrevInstall 1
  ${EndIf}

  StrCpy $OptStartMenu ${BST_CHECKED}
  StrCpy $OptDesktop ${BST_CHECKED}
  StrCpy $OptAssocDocx ${BST_CHECKED}
  StrCpy $OptLaunchAfter ${BST_UNCHECKED}

  Call CheckWebView2Runtime
  ${Unless} ${Silent}
    !insertmacro MUI_LANGDLL_DISPLAY
  ${EndUnless}
FunctionEnd

Function .onInstFailed
  SetRegView 64
  SetShellVarContext all
  ; Clean temporary staging folder from failed installation
  RMDir /r "$TEMP\${PRODUCTNAME}"
  ; Roll back partial artifacts only for a fresh failed install (preserve prior working install on upgrade failure)
  ${If} $HadPrevInstall == 0
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    Delete "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk"
    RMDir "$SMPROGRAMS\${PRODUCTNAME}"
    Delete "$INSTDIR\${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\WebView2Loader.dll"
    Delete "$INSTDIR\LICENSE"
    Delete "$INSTDIR\uninstall.exe"
    RMDir "$INSTDIR"
    DeleteRegValue HKLM "Software\Classes\.docx\OpenWithProgids" "AuraWord.Document"
    DeleteRegKey HKLM "Software\Classes\AuraWord.Document"
    DeleteRegKey HKLM "${UNINST_KEY}"
    DeleteRegKey HKLM "${APP_REG_KEY}"
  ${EndIf}
FunctionEnd

; ---------------- Custom Branded Install Options Page ----------------
Function InstallOptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "Параметры установки" "Настройте ярлыки и системную интеграцию ${PRODUCTNAME}."
  nsDialogs::Create 1018
  Pop $InstDialog
  ${If} $InstDialog == error
    Abort
  ${EndIf}
  SetCtlColors $InstDialog ${AW_INK} ${AW_BG}

  ; Heading card
  ${NSD_CreateLabel} 0 0 100% 26u "Установка для всех пользователей (x64):$\r$\n$INSTDIR"
  Pop $0
  SendMessage $0 ${WM_SETFONT} $FontTitle 0
  SetCtlColors $0 ${AW_ACCENT} ${AW_BG}

  ; Divider
  ${NSD_CreateHLine} 0 28u 100% 1u ""
  Pop $0
  SetCtlColors $0 ${AW_BORDER} ${AW_BORDER}

  ${NSD_CreateCheckbox} 4u 36u 96% 14u "Создать ярлык в меню «Пуск» (${PRODUCTNAME})"
  Pop $ChkStartMenu
  SendMessage $ChkStartMenu ${WM_SETFONT} $FontBody 0
  SetCtlColors $ChkStartMenu ${AW_INK} ${AW_BG}
  ${NSD_SetState} $ChkStartMenu $OptStartMenu

  ${NSD_CreateCheckbox} 4u 54u 96% 14u "Создать ярлык на рабочем столе"
  Pop $ChkDesktop
  SendMessage $ChkDesktop ${WM_SETFONT} $FontBody 0
  SetCtlColors $ChkDesktop ${AW_INK} ${AW_BG}
  ${NSD_SetState} $ChkDesktop $OptDesktop

  ${NSD_CreateCheckbox} 4u 72u 96% 14u "Связать файлы .docx с ${PRODUCTNAME} (Открыть с помощью)"
  Pop $ChkAssocDocx
  SendMessage $ChkAssocDocx ${WM_SETFONT} $FontBody 0
  SetCtlColors $ChkAssocDocx ${AW_INK} ${AW_BG}
  ${NSD_SetState} $ChkAssocDocx $OptAssocDocx

  ${NSD_CreateHLine} 0 92u 100% 1u ""
  Pop $0
  SetCtlColors $0 ${AW_BORDER} ${AW_BORDER}

  ${NSD_CreateCheckbox} 4u 99u 96% 14u "Запустить ${PRODUCTNAME} после завершения установки"
  Pop $ChkLaunchAfter
  SendMessage $ChkLaunchAfter ${WM_SETFONT} $FontBody 0
  SetCtlColors $ChkLaunchAfter ${AW_INK} ${AW_BG}
  ${NSD_SetState} $ChkLaunchAfter $OptLaunchAfter

  ${NSD_CreateLabel} 0 120u 100% 14u "Пользовательские документы (.docx) и системный компонент WebView2 не затрагиваются."
  Pop $0
  SendMessage $0 ${WM_SETFONT} $FontSmall 0
  SetCtlColors $0 ${AW_MUTED} ${AW_BG}

  nsDialogs::Show
FunctionEnd

Function InstallOptionsPageLeave
  ${NSD_GetState} $ChkStartMenu $OptStartMenu
  ${NSD_GetState} $ChkDesktop $OptDesktop
  ${NSD_GetState} $ChkAssocDocx $OptAssocDocx
  ${NSD_GetState} $ChkLaunchAfter $OptLaunchAfter
FunctionEnd

; ---------------- Uninstaller Init & Cleanup Options Page ----------------
Function un.onInit
  SetRegView 64
  SetShellVarContext all
  Call un.ApplyBrandTheme
  StrCpy $UnOptCleanData ${BST_UNCHECKED}
  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif
FunctionEnd

Function un.CleanupOptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "Удаление ${PRODUCTNAME}" "Выберите дополнительные параметры очистки перед удалением программы."
  nsDialogs::Create 1018
  Pop $UnDialog
  ${If} $UnDialog == error
    Abort
  ${EndIf}
  SetCtlColors $UnDialog ${AW_INK} ${AW_BG}

  ${NSD_CreateLabel} 0 0 100% 24u "Файлы программы, ярлыки и системные записи реестра ${PRODUCTNAME} будут удалены."
  Pop $0
  SendMessage $0 ${WM_SETFONT} $FontTitle 0
  SetCtlColors $0 ${AW_INK} ${AW_BG}

  ${NSD_CreateHLine} 0 28u 100% 1u ""
  Pop $0
  SetCtlColors $0 ${AW_BORDER} ${AW_BORDER}

  ${NSD_CreateCheckbox} 4u 40u 96% 16u "Удалить настройки и кэш AuraWord"
  Pop $UnChkCleanData
  SendMessage $UnChkCleanData ${WM_SETFONT} $FontBody 0
  SetCtlColors $UnChkCleanData ${AW_INK} ${AW_BG}
  ${NSD_SetState} $UnChkCleanData $UnOptCleanData

  ${NSD_CreateLabel} 4u 62u 96% 32u "Если флажок не отмечен, ваши настройки, шаблоны и файлы автовосстановления сохранятся.$\r$\nВаши документы (.docx) и компонент Microsoft Edge WebView2 НИКОГДА не удаляются."
  Pop $0
  SendMessage $0 ${WM_SETFONT} $FontSmall 0
  SetCtlColors $0 ${AW_MUTED} ${AW_BG}

  nsDialogs::Show
FunctionEnd

Function un.CleanupOptionsPageLeave
  ${NSD_GetState} $UnChkCleanData $UnOptCleanData
FunctionEnd

; ---------------- Main Install Section ----------------
Section "Install"
  SetRegView 64
  SetShellVarContext all

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  ; Prepare clean install folder
  SetOutPath "$INSTDIR"
  File "..\target\release\${MAINBINARYNAME}.exe"
  !if /FileExists "..\..\LICENSE"
    File "..\..\LICENSE"
  !endif
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Compute installed size in KB for Windows Apps & Features
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2

  ; Full 64-bit HKLM install & Uninstall metadata
  WriteRegStr HKLM "${APP_REG_KEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${UNINST_KEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr HKLM "${UNINST_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKLM "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINST_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKLM "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegStr HKLM "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegDWORD HKLM "${UNINST_KEY}" "EstimatedSize" $0
  WriteRegDWORD HKLM "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINST_KEY}" "NoRepair" 1

  ; Shortcuts for all users
  ${If} $OptStartMenu == ${BST_CHECKED}
    CreateDirectory "$SMPROGRAMS\${PRODUCTNAME}"
    CreateShortCut "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  ${EndIf}
  ${If} $OptDesktop == ${BST_CHECKED}
    CreateShortCut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  ${EndIf}

  ; .docx OpenWithProgids association (never overrides user's default .docx handler)
  ${If} $OptAssocDocx == ${BST_CHECKED}
    WriteRegStr HKLM "Software\Classes\AuraWord.Document" "" "Документ Word (AuraWord)"
    WriteRegStr HKLM "Software\Classes\AuraWord.Document\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
    WriteRegStr HKLM "Software\Classes\AuraWord.Document\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    WriteRegStr HKLM "Software\Classes\.docx\OpenWithProgids" "AuraWord.Document" ""
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ; Clean installer temporary staging artifacts after successful installation
  RMDir /r "$TEMP\${PRODUCTNAME}"

  ${If} $OptLaunchAfter == ${BST_CHECKED}
    Exec '"$INSTDIR\${MAINBINARYNAME}.exe"'
  ${EndIf}
SectionEnd

; ---------------- Main Uninstall Section ----------------
Section "Uninstall"
  SetRegView 64
  SetShellVarContext all

  ; Remove shortcuts
  Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  Delete "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk"
  RMDir "$SMPROGRAMS\${PRODUCTNAME}"

  ; Remove AuraWord ProgID & OpenWithProgids association (never deletes unrelated .docx handlers)
  DeleteRegValue HKLM "Software\Classes\.docx\OpenWithProgids" "AuraWord.Document"
  DeleteRegKey HKLM "Software\Classes\AuraWord.Document"

  ; Remove HKLM install & Uninstall metadata
  DeleteRegKey HKLM "${UNINST_KEY}"
  DeleteRegKey HKLM "${APP_REG_KEY}"

  ; Always clean namespaced installer temp directory (never touches broad $TEMP or user documents)
  RMDir /r "$TEMP\${PRODUCTNAME}"

  ; Remove user settings and cache ONLY if the single unchecked checkbox was explicitly enabled
  ; Never deletes user .docx documents or Microsoft Edge WebView2 Runtime
  ${If} $UnOptCleanData == ${BST_CHECKED}
    SetShellVarContext current
    RMDir /r "$APPDATA\${BUNDLEID}"
    RMDir /r "$LOCALAPPDATA\${BUNDLEID}"
    SetShellVarContext all
  ${EndIf}

  ; Remove installed binaries
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE"

  ; Deferred hidden self-cleanup of uninstall.exe and empty $INSTDIR (zero visible console window)
  System::Call 'shell32::ShellExecuteW(i 0, w "open", w "$SYSDIR\cmd.exe", w "/c ping -n 2 127.0.0.1 >nul & del /f /q $\"$INSTDIR\uninstall.exe$\" & rmdir $\"$INSTDIR$\"", w "$TEMP", i 0)'
SectionEnd
