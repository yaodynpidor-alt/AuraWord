@echo off
rem AuraWord - build EXE + installers (slow, optional)
rem Double-click this file. It never needs arguments, a terminal, or administrator rights.
setlocal EnableExtensions DisableDelayedExpansion
title AuraWord - build EXE + installers (slow, optional)
chcp 65001 >nul 2>&1

rem Folder of THIS file: independent of the current directory, safe for spaces / parentheses / non-ASCII characters.
set "ROOT=%~dp0"
set "APP=%ROOT%auraword"
set "SCRIPT=%APP%\scripts\build-exe.mjs"

if not exist "%SCRIPT%" goto :noscript
where node >nul 2>&1
if errorlevel 1 goto :nonode

pushd "%APP%"
if errorlevel 1 goto :nopushd
node "%SCRIPT%" --final --bundle %*
set "RC=%ERRORLEVEL%"
popd
if not "%RC%"=="0" goto :fail

echo.
echo Done: installers are in auraword\target\release\bundle
if not defined AURAWORD_NO_PAUSE pause
exit /b 0

:noscript
echo.
echo [ERROR] Cannot find the build script:
echo         %SCRIPT%
echo         Keep this .bat file in the repository root, next to the "auraword" folder.
goto :fail

:nonode
echo.
echo [ERROR] Node.js was not found in PATH.
echo         Install Node.js LTS from https://nodejs.org/ and run this file again.
goto :fail

:nopushd
echo.
echo [ERROR] Cannot open the project folder:
echo         %APP%
goto :fail

:fail
echo.
echo INSTALLER BUILD FAILED.
echo This window stays open so you can read the message above.
if not defined AURAWORD_NO_PAUSE pause
exit /b 1
