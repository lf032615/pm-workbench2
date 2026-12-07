@echo off
title Plane - First-time setup
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v5 - first-time setup
echo   (bundled toolchain: no installs needed)
echo ============================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup.ps1"
if errorlevel 1 (
    echo.
    echo [FAILED] Setup interrupted. Please screenshot the error above and send it back.
    pause
    exit /b 1
)

echo.
echo Setup complete. Double-click start.bat for daily launch.
pause
