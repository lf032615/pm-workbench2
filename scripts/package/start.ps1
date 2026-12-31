# PlanePM portable edition - start (PowerShell 5.1 compatible, no admin rights)
# Usage: double-click start.bat            (http://localhost:8000)
#        start.bat -Port 8010              (another port)
#
# One process only: this window runs the database migration, then the web
# server. Close this window (or double-click stop.bat) to stop.
param(
    [int]$Port = 8000
)

# "Continue", not "Stop": the Python tools log progress on stderr, and under
# "Stop" PowerShell 5.1 turns any redirected stderr line into a terminating
# error. Every step below checks $LASTEXITCODE explicitly instead.
$ErrorActionPreference = "Continue"
$root = $PSScriptRoot | Split-Path -Parent
$app = Join-Path $root "app"
$python = Join-Path $root "python\python.exe"
$runtime = Join-Path $app "runtime"
$web = Join-Path $root "web"
$data = Join-Path $root "data"

if (-not (Test-Path $python)) { throw "python\python.exe not found - the package folder is incomplete. Unzip the whole package again." }
if (-not (Test-Path (Join-Path $app "manage.py"))) { throw "app\manage.py not found - the package folder is incomplete. Unzip the whole package again." }
if (-not (Test-Path (Join-Path $web "index.html"))) { throw "web\index.html not found - the package folder is incomplete. Unzip the whole package again." }

# ---- Port check -----------------------------------------------------------
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
    throw "Port $Port is already in use. Close the other program, or start with: start.bat -Port 8010"
}

# ---- Environment (nothing to configure; everything is derived from the folder) ----
$env:Path = "$(Split-Path $python -Parent);$env:Path"
$env:PYTHONPATH = $runtime
$env:PYTHONUTF8 = "1"
$env:DJANGO_SETTINGS_MODULE = "plane.settings.single_user"
$env:DATA_ROOT = $data
$env:WEB_BUILD_DIR = $web
$env:PORT = "$Port"
$env:DEBUG = "0"

Set-Location $app

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  PlanePM - starting on http://localhost:$Port" -ForegroundColor Cyan
Write-Host "  Data folder: $data" -ForegroundColor DarkCyan
Write-Host "============================================" -ForegroundColor Cyan

# ---- Database schema ------------------------------------------------------
Write-Host "==> Checking database..." -ForegroundColor Cyan
# First run: copy the pre-built schema shipped with the package (seconds)
# instead of replaying ~100 migrations (minutes). Later upgrades still run
# `migrate` below, so a schema newer than the template is applied normally.
$dbFile = Join-Path $data "plane.sqlite3"
$dbTemplate = Join-Path $root "data-template\plane.sqlite3"
if (-not (Test-Path $dbFile) -and (Test-Path $dbTemplate)) {
    New-Item -ItemType Directory -Path $data -Force | Out-Null
    Copy-Item -LiteralPath $dbTemplate -Destination $dbFile
    Write-Host "    Database created from the packaged schema." -ForegroundColor DarkCyan
}
& $python manage.py migrate --noinput
if ($LASTEXITCODE -ne 0) { throw "Database migration failed - see the log above." }

# ---- Scheduled maintenance (cleanup, issue automations) ----------------------
# Runs once per start instead of a background scheduler; failures never block.
& $python manage.py run_scheduled_tasks --quiet 2>$null
if ($LASTEXITCODE -ne 0) { Write-Host "    some maintenance tasks failed - the app still starts" -ForegroundColor Yellow }

# ---- First run: create the single account + default workspace/project ----
# Idempotent: does nothing when the account already exists.
$seedMarker = Join-Path $data ".seeded"
if (-not (Test-Path $seedMarker)) {
    Write-Host "==> First start: creating your workspace..." -ForegroundColor Cyan
    $password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 20 | ForEach-Object { [char]$_ })
    & $python manage.py seed_single_user --email "user@plane.local" --password $password --name "User" --workspace "personal" --project "Personal"
    if ($LASTEXITCODE -ne 0) { throw "Initial setup failed - see the log above." }
    Set-Content -Path $seedMarker -Value "ok" -Encoding ASCII
}

# ---- Open the browser once the server answers -----------------------------
$url = "http://localhost:$Port"
Start-Process powershell -WindowStyle Hidden -ArgumentList @(
    "-NoProfile", "-Command", "for (`$i=0; `$i -lt 60; `$i++) { try { `$r = Invoke-WebRequest -UseBasicParsing '$url' -TimeoutSec 2; break } catch { Start-Sleep -Seconds 1 } }; Start-Process '$url'"
) | Out-Null

# ---- Web server (blocking) ------------------------------------------------
Write-Host "==> Running. Keep this window open; close it to stop." -ForegroundColor Green
& $python manage.py runserver $Port --noreload
