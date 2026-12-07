@echo off
title Plane - Stop
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v5 - one-click stop
echo ============================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\stop.ps1"
echo.
echo Stopped. Data is safe (kept in apps\api\data or the DATA_ROOT from .env).
pause
