@echo off
title PlanePM - Start
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\start.ps1" %*
if errorlevel 1 (
    echo.
    echo [FAILED] Start failed. Please screenshot the error above and send it back.
    pause
    exit /b 1
)
