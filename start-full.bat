@echo off
title Plane - Start (full)
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v7 - full start
echo   API + web (8000) + celery worker + beat
echo ============================================
echo.
echo   Use this only when you need background jobs:
echo   notifications, scheduled automation, cleanup.
echo   Daily use: start.bat (one process, no worker).
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\start.ps1"
if errorlevel 1 (
    echo.
    echo [FAILED] Start failed. Please screenshot the error above and send it back.
    pause
    exit /b 1
)

echo.
echo Opening http://localhost:8000
start "" http://localhost:8000
timeout /t 5 >nul
exit /b 0
