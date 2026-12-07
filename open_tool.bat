@echo off
cd /d "%~dp0"
start "Fritech PDF v2 Server" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_pwa.ps1"
