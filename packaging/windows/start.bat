@echo off
rem Double-click to run. A browser window opens; keep this window open while you want the gate updated.
title BTC Times Gate
cd /d "%~dp0"
set OPEN_BROWSER=1
set DATA_DIR=%~dp0data
"%~dp0node\node.exe" "%~dp0app\src\server.js"
echo.
echo Stopped. Press any key to close.
pause >nul
