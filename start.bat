@echo off
title Plane - Start
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v7 - daily start
echo   API + prebuilt web app, one port (8000)
echo ============================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\start.ps1" -NoWorker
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
