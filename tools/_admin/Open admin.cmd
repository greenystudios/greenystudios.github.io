@echo off
setlocal
title Greeny Studios editor
cd /d "%~dp0"

rem A working Node 18 or newer: the installed one first, then the one that came with Python's nodejs package
call :try node
if defined NODE goto run
call :try "%ProgramFiles%\nodejs\node.exe"
if defined NODE goto run
for /f "delims=" %%P in ('python -c "import sysconfig, site; print(sysconfig.get_path('purelib')); print(site.getusersitepackages())" 2^>nul') do (
    if not defined NODE call :try "%%P\nodejs\node.exe"
)
if defined NODE goto run

echo.
echo   The editor needs Node.js 18 or newer. Install the LTS version from https://nodejs.org and try again.
echo.
pause
exit /b 1

:run
%NODE% server.mjs
if errorlevel 1 pause
exit /b

:try
%1 -e "process.exit(+process.versions.node.split('.')[0] >= 18 ? 0 : 1)" >nul 2>nul
if not errorlevel 1 set NODE=%1
exit /b
