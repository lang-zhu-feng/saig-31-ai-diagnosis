@echo off
setlocal
cd /d "%~dp0"
set "NODE=node.exe"
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
"%NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" || (echo Please install Node.js 24 or later. & pause & exit /b 1)
set "BIND=127.0.0.1"
set "PORT=8631"
if defined SAIG31_PORT set "PORT=%SAIG31_PORT%"
"%NODE%" launch.cjs --open
if errorlevel 1 if not defined SAIG_HEADLESS pause
