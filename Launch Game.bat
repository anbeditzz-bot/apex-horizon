@echo off
title APEX HORIZON
cd /d "%~dp0"
if exist "node_modules\.bin\electron.cmd" (
    echo Launching APEX HORIZON Desktop App...
    start "" /B "node_modules\.bin\electron.cmd" .
    exit /b 0
)
echo Electron not found — launching standalone desktop app window...
start "" /B node server.js
timeout /t 1 /nobreak >nul
if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:4173/ --start-maximized
) else if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:4173/ --start-maximized
) else (
    start "" "http://127.0.0.1:4173/"
)
exit /b 0
