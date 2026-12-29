@echo off
rem AuraWord - full QA (tests, Rust checks, Windows checks)
rem Double-click this file. It never needs arguments, a terminal, or administrator rights.
setlocal EnableExtensions DisableDelayedExpansion
title AuraWord - full QA (tests, Rust checks, Windows checks)
chcp 65001 >nul 2>&1

rem Folder of THIS file: independent of the current directory, safe for spaces / parentheses / non-ASCII characters.
set "ROOT=%~dp0"
set "APP=%ROOT%auraword"
set "SCRIPT=%APP%\scripts\full-qa.mjs"

if not exist "%SCRIPT%" goto :noscript
where node >nul 2>&1
if errorlevel 1 goto :nonode

pushd "%APP%"
if errorlevel 1 goto :nopushd
node "%SCRIPT%" %*
set "RC=%ERRORLEVEL%"
popd
if "%RC%"=="2" goto :blocked
if not "%RC%"=="0" goto :fail

echo.
echo Full QA finished: ALL CHECKS PASSED (see artifacts\qa\qa-report.json)
if not defined AURAWORD_NO_PAUSE pause
exit /b 0

:blocked
echo.
echo FULL QA FINISHED WITH BLOCKED CHECKS (no failures).
echo BLOCKED means a check could not run on this machine - it is NOT a pass and NOT a failure.
echo See artifacts\qa\qa-report.json for details.
if not defined AURAWORD_NO_PAUSE pause
exit /b 2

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
echo FULL QA REPORTED FAILURES (see the table above).
echo This window stays open so you can read the message above.
if not defined AURAWORD_NO_PAUSE pause
exit /b 1
