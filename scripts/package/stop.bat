@echo off
title PlanePM - Stop
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\stop.ps1" %*
echo.
echo Stopped. Double-click start.bat to start again.
pause
