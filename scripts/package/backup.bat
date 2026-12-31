@echo off
title PlanePM - Backup
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\backup.ps1" %*
echo.
pause
