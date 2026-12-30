@echo off
rem AuraWord - single root launcher
rem Instantly compiles AuraWord-Setup.exe and AuraWord-Uninstall.exe into the repo root
rem via built-in Windows .NET Framework 4.x csc.exe, then launches AuraWord-Setup.exe.
rem Building AuraWord.exe (former BUILD_EXE.bat) is handled inside AuraWord-Setup.exe GUI.
setlocal EnableExtensions DisableDelayedExpansion
title AuraWord - Build Installer and Uninstaller
chcp 65001 >nul 2>&1

set "ROOT=%~dp0"
set "APP=%ROOT%auraword"
set "SRC=%APP%\desktop\win-installer"
set "OUT_SETUP=%ROOT%AuraWord-Setup.exe"
set "OUT_UNINST=%ROOT%AuraWord-Uninstall.exe"

if not exist "%SRC%\SharedUi.cs" goto :nosrc
if not exist "%SRC%\AuraWordSetup.cs" goto :nosrc
if not exist "%SRC%\AuraWordUninstall.cs" goto :nosrc

set "CSC="
if exist "%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not defined CSC if exist "%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not defined CSC goto :nocsc

echo [AuraWord] Compiling AuraWord-Setup.exe ...
"%CSC%" /nologo /target:winexe /platform:anycpu /optimize+ /debug- /codepage:65001 /utf8output /out:"%OUT_SETUP%" /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "%SRC%\SharedUi.cs" "%SRC%\AuraWordSetup.cs"
if errorlevel 1 goto :fail

echo [AuraWord] Compiling AuraWord-Uninstall.exe ...
"%CSC%" /nologo /target:winexe /platform:anycpu /optimize+ /debug- /codepage:65001 /utf8output /out:"%OUT_UNINST%" /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "%SRC%\SharedUi.cs" "%SRC%\AuraWordUninstall.cs"
if errorlevel 1 goto :fail

echo [AuraWord] Ready:
echo            %OUT_SETUP%
echo            %OUT_UNINST%

if /i "%~1"=="--build-only" exit /b 0

echo [AuraWord] Launching AuraWord-Setup.exe ...
start "" "%OUT_SETUP%"
exit /b 0

:nosrc
echo.
echo [ERROR] Installer C# sources not found in:
echo         %SRC%
echo         Keep INSTALLER.bat in the repository root next to the "auraword" folder.
goto :fail

:nocsc
echo.
echo [ERROR] Windows .NET Framework 4.x compiler (csc.exe) was not found.
echo         Expected at %WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
goto :fail

:fail
echo.
echo INSTALLER BUILD FAILED.
echo This window stays open so you can read the message above.
if not defined AURAWORD_NO_PAUSE pause
exit /b 1
