@echo off
rem Used by autostart: runs without opening a browser.
cd /d "%~dp0"
if not exist "%~dp0data" mkdir "%~dp0data"
set DATA_DIR=%~dp0data
"%~dp0node\node.exe" "%~dp0app\src\server.js" > "%~dp0data\log.txt" 2>&1
