@echo off
rem Start BTC Times Gate silently every time you log in to Windows.
set VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\BTC Times Gate.vbs
if not exist "%~dp0data" mkdir "%~dp0data"
> "%VBS%" echo CreateObject("WScript.Shell").Run """%~dp0run-hidden.bat""", 0, False
echo Autostart is ON. It will run in the background after every login.
echo Settings page: http://localhost:8080/setup
pause
