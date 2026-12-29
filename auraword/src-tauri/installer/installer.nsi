; AuraWord AW-006 Custom NSIS GUI Installer & GUI Uninstaller Template (Tauri v2)
; Built with MUI2 + nsDialogs (full graphical wizards, zero console prompts).
; NOTE: Requires Windows + makensis (NSIS 3.x) for compilation; NOT compiled inside Linux CI.
;
; Default per-user install location: %LOCALAPPDATA%\Programs\AuraWord
; User documents, settings, AutoRecover, and templates live outside $INSTDIR and are
; NEVER removed on upgrade or default uninstall.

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

Name "${PRODUCTNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${PRODUCTNAME}"
InstallDirRegKey HKCU "Software\${PUBLISHER}\${PRODUCTNAME}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

; Branded GUI artwork (MUI2)
!define MUI_ICON "icons\icon.ico"
!define MUI_UNICON "icons\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "installer\header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "installer\uninstaller-header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "installer\sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "installer\sidebar.bmp"
!define MUI_ABORTWARNING
!define MUI_UNABORTWARNING

; Installer options state
Var OptStartMenu
Var OptDesktop
Var OptAssocDocx
Var OptLaunchAfter
Var ChkStartMenu
Var ChkDesktop
Var ChkAssocDocx
Var ChkLaunchAfter

; Uninstaller cleanup options state
Var UnOptTemp
Var UnOptSettings
Var UnOptRecovery
Var UnOptTemplates
Var UnChkRuntime
Var UnChkTemp
Var UnChkSettings
Var UnChkRecovery
Var UnChkTemplates
Var UnDialog

; Include project hooks when provided
!if /FileExists "installer\hooks.nsh"
  !include "installer\hooks.nsh"
!endif

; ---------------- Installer Wizard Pages ----------------
!insertmacro MUI_PAGE_WELCOME
!if /FileExists "..\..\LICENSE"
  !insertmacro MUI_PAGE_LICENSE "..\..\LICENSE"
!endif
!insertmacro MUI_PAGE_DIRECTORY
Page custom InstallOptionsPageCreate InstallOptionsPageLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${MAINBINARYNAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить ${PRODUCTNAME}"
!insertmacro MUI_PAGE_FINISH

; ---------------- Uninstaller Wizard Pages ----------------
!insertmacro MUI_UNPAGE_WELCOME
UninstPage custom un.CleanupOptionsPageCreate un.CleanupOptionsPageLeave
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"

; ---------------- Installer Hooks & Init ----------------
Function .onInit
  StrCpy $OptStartMenu ${BST_CHECKED}
  StrCpy $OptDesktop ${BST_CHECKED}
  StrCpy $OptAssocDocx ${BST_CHECKED}
  StrCpy $OptLaunchAfter ${BST_UNCHECKED}
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Function InstallOptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "Параметры установки" "Выберите ярлыки и ассоциации файлов для ${PRODUCTNAME}."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "AuraWord будет установлен в папку пользователя без прав администратора:$\r$\n$INSTDIR"
  Pop $0

  ${NSD_CreateCheckbox} 0 32u 100% 14u "Создать ярлык в меню «Пуск» (${PRODUCTNAME})"
  Pop $ChkStartMenu
  ${NSD_SetState} $ChkStartMenu $OptStartMenu

  ${NSD_CreateCheckbox} 0 50u 100% 14u "Создать ярлык на рабочем столе"
  Pop $ChkDesktop
  ${NSD_SetState} $ChkDesktop $OptDesktop

  ${NSD_CreateCheckbox} 0 68u 100% 14u "Связать файлы .docx с ${PRODUCTNAME} (Открыть с помощью)"
  Pop $ChkAssocDocx
  ${NSD_SetState} $ChkAssocDocx $OptAssocDocx

  ${NSD_CreateCheckbox} 0 92u 100% 14u "Запустить ${PRODUCTNAME} после завершения установки"
  Pop $ChkLaunchAfter
  ${NSD_SetState} $ChkLaunchAfter $OptLaunchAfter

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
  StrCpy $UnOptTemp ${BST_CHECKED}
  StrCpy $UnOptSettings ${BST_UNCHECKED}
  StrCpy $UnOptRecovery ${BST_UNCHECKED}
  StrCpy $UnOptTemplates ${BST_UNCHECKED}
  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif
FunctionEnd

Function un.CleanupOptionsPageCreate
  !insertmacro MUI_HEADER_TEXT "Параметры удаления" "Выберите, какие дополнительные данные приложения удалить."
  nsDialogs::Create 1018
  Pop $UnDialog
  ${If} $UnDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "Сохранённые документы пользователя (.docx) НИКОГДА не удаляются.$\r$\nВыберите дополнительные данные ${PRODUCTNAME} для очистки:"
  Pop $0

  ${NSD_CreateCheckbox} 0 30u 100% 14u "Файлы программы, ярлыки и запись удаления (обязательно)"
  Pop $UnChkRuntime
  ${NSD_SetState} $UnChkRuntime ${BST_CHECKED}
  EnableWindow $UnChkRuntime 0

  ${NSD_CreateCheckbox} 0 48u 100% 14u "Временные файлы и кэш приложения (%LOCALAPPDATA%\${BUNDLEID}\Temp)"
  Pop $UnChkTemp
  ${NSD_SetState} $UnChkTemp $UnOptTemp

  ${NSD_CreateCheckbox} 0 66u 100% 14u "Локальные настройки приложения (settings.json)"
  Pop $UnChkSettings
  ${NSD_SetState} $UnChkSettings $UnOptSettings

  ${NSD_CreateCheckbox} 0 84u 100% 14u "Файлы автовосстановления (AutoRecover)"
  Pop $UnChkRecovery
  ${NSD_SetState} $UnChkRecovery $UnOptRecovery

  ${NSD_CreateCheckbox} 0 102u 100% 14u "Пользовательские шаблоны внутри профиля приложения"
  Pop $UnChkTemplates
  ${NSD_SetState} $UnChkTemplates $UnOptTemplates

  nsDialogs::Show
FunctionEnd

Function un.CleanupOptionsPageLeave
  ${NSD_GetState} $UnChkTemp $UnOptTemp
  ${NSD_GetState} $UnChkSettings $UnOptSettings
  ${NSD_GetState} $UnChkRecovery $UnOptRecovery
  ${NSD_GetState} $UnChkTemplates $UnOptTemplates
FunctionEnd

; ---------------- Main Install Section ----------------
Section "Install"
  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  SetOutPath "$INSTDIR"
  File "..\target\release\${MAINBINARYNAME}.exe"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Persist install directory metadata
  WriteRegStr HKCU "Software\${PUBLISHER}\${PRODUCTNAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "DisplayIcon" "$INSTDIR\${MAINBINARYNAME}.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}" "NoRepair" 1

  ${If} $OptStartMenu == ${BST_CHECKED}
    CreateDirectory "$SMPROGRAMS\${PRODUCTNAME}"
    CreateShortCut "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  ${EndIf}
  ${If} $OptDesktop == ${BST_CHECKED}
    CreateShortCut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  ${EndIf}
  ${If} $OptAssocDocx == ${BST_CHECKED}
    WriteRegStr HKCU "Software\Classes\AuraWord.Document" "" "Документ Word (AuraWord)"
    WriteRegStr HKCU "Software\Classes\AuraWord.Document\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
    WriteRegStr HKCU "Software\Classes\AuraWord.Document\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    WriteRegStr HKCU "Software\Classes\.docx\OpenWithProgids" "AuraWord.Document" ""
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ${If} $OptLaunchAfter == ${BST_CHECKED}
    Exec '"$INSTDIR\${MAINBINARYNAME}.exe"'
  ${EndIf}
SectionEnd

; ---------------- Main Uninstall Section ----------------
Section "Uninstall"
  Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  Delete "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk"
  RMDir "$SMPROGRAMS\${PRODUCTNAME}"

  ; Remove AuraWord ProgID & OpenWithProgids association (never deletes unrelated .docx handlers)
  DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "AuraWord.Document"
  DeleteRegKey HKCU "Software\Classes\AuraWord.Document"

  ; Remove namespaced app-owned temporary files only (never broad $TEMP or $DOCUMENTS)
  ${If} $UnOptTemp == ${BST_CHECKED}
    RMDir /r "$LOCALAPPDATA\${BUNDLEID}\Temp"
    RMDir /r "$TEMP\${PRODUCTNAME}"
  ${EndIf}

  ; Optional user-profile data cleanup (unchecked by default)
  ${If} $UnOptSettings == ${BST_CHECKED}
    Delete "$APPDATA\${BUNDLEID}\settings.json"
  ${EndIf}
  ${If} $UnOptRecovery == ${BST_CHECKED}
    RMDir /r "$APPDATA\${BUNDLEID}\recovery"
  ${EndIf}
  ${If} $UnOptTemplates == ${BST_CHECKED}
    RMDir /r "$APPDATA\${BUNDLEID}\templates"
  ${EndIf}

  ; Clean up empty app-data root only (fails harmlessly if files remain)
  RMDir "$LOCALAPPDATA\${BUNDLEID}"
  RMDir "$APPDATA\${BUNDLEID}"

  ; Remove installed binaries & Uninstall metadata
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
  DeleteRegKey HKCU "Software\${PUBLISHER}\${PRODUCTNAME}"
SectionEnd
