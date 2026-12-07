@echo off
title Plane - Start (dev)
cd /d "%~dp0"

echo ============================================
echo   Plane single-user v7 - dev start
echo   API (8000) + Vite dev server (3000)
echo ============================================
echo.
echo   Only for editing frontend code (hot reload).
echo   Daily use: start.bat. After frontend edits are
echo   done: run rebuild-web.bat, then start.bat.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\start.ps1" -DevWeb -NoWorker
if errorlevel 1 (
    echo.
    echo [FAILED] Start failed. Please screenshot the error above and send it back.
    pause
    exit /b 1
)

echo.
echo Opening http://localhost:3000 (Vite hot reload, first compile ~30-60s)
start "" http://localhost:3000
timeout /t 5 >nul
exit /b 0
