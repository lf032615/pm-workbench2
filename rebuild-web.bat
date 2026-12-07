@echo off
title Plane - Rebuild web bundle
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v7 - rebuild web bundle
echo   (after editing anything under apps\web)
echo ============================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\rebuild-web.ps1"
if errorlevel 1 (
    echo.
    echo [FAILED] Rebuild failed. Please screenshot the error above and send it back.
    pause
    exit /b 1
)

echo.
pause
exit /b 0
