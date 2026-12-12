# Plane single-user v7 - daily start (bundled toolchain)
# Usage: double-click start.bat  (API only, serves the prebuilt web bundle)
#   -DevWeb      also start the Vite dev server on :3000 (frontend hot reload)
#   -NoWorker    skip celery worker/beat (modest background jobs)
#   -NoWeb       skip the web bundle check entirely (API only)
#
# v7 note: the web app is no longer a separate Vite server. apps/web is a
# static client bundle (react-router ssr: false) served by Django itself on
# :8000 (plane/settings/single_user.py WEB_BUILD_DIR + plane/urls.py
# catch-all), so the browser talks to one origin and there is no CORS/proxy
# hop. Frontend edits need `rebuild-web.bat` (or -DevWeb for hot reload).
param(
    [switch]$DevWeb,
    [switch]$NoWeb,
    [switch]$NoWorker
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot | Split-Path -Parent
$api = Join-Path $root "apps\api"
$envFile = Join-Path $root ".env.single-user"

if (-not (Test-Path $envFile)) {
    throw ".env.single-user not found - run scripts\setup.ps1 first (double-click setup.bat)"
}

# ---- Bundled toolchain (v5+): tools\ first, session PATH only ----
. (Join-Path $root "tools\use-tools.ps1")
Use-BundledToolchain -Mode "runtime"

# ---- Parse .env into process environment (Django settings read the
# process env only, they do not auto-load .env files) ----
Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#")) {
        $parts = $line -split "=", 2
        if ($parts.Count -eq 2) {
            $val = $parts[1].Trim().Trim('"')
            if ($val -ne "") { Set-Item -Path ("Env:" + $parts[0].Trim()) -Value $val }
        }
    }
}
$env:DJANGO_SETTINGS_MODULE = "plane.settings.single_user"

# DATA_ROOT: empty = apps/api/data (handled inside settings)
$dataRootShown = Join-Path $api "data"
if ($env:DATA_ROOT) { $dataRootShown = $env:DATA_ROOT }
Write-Host ("==> Data root: " + $dataRootShown) -ForegroundColor Cyan

# ---- Kill stale processes (beat/workers must be cleaned before restart) ----
Write-Host "==> Cleaning stale processes..." -ForegroundColor Cyan
Get-Process celery -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
foreach ($port in 8000, 3000) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue }
}

# ---- Apply pending migrations ----
# A schema change that reaches the app without its migration fails far from the
# migration itself (a missing column shows up as a 500 on an unrelated request,
# e.g. "Failed to upload cover image" while creating a project), so apply them
# here every time instead of hoping the user remembers `manage.py migrate`.
Write-Host "==> Applying database migrations..." -ForegroundColor Cyan
Push-Location $api
try {
    & uv run python manage.py migrate --noinput
    if ($LASTEXITCODE -ne 0) { throw "database migration failed - fix it before starting (see the log above)" }
} finally {
    Pop-Location
}

$commonPrefix = "`$env:DJANGO_SETTINGS_MODULE='plane.settings.single_user';"
$toolsPath = $env:Path   # pass current session PATH (with tools\) to children

# NOTE (v6 fix): Start-Process has NO -WindowTitle parameter on Windows
# PowerShell 5.1 (v5 crashed here). Each child window sets its own title
# via $host.UI.RawUI.WindowTitle instead - stop.ps1 matches on these titles.

# ---- API :8000 ----
Write-Host "==> Starting Django API (http://localhost:8000)..." -ForegroundColor Cyan
Start-Process -WorkingDirectory $api powershell -ArgumentList @(
    "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='plane-api'; $commonPrefix `$env:Path='$toolsPath'; uv run python manage.py runserver 8000"
) | Out-Null

# ---- worker / beat ----
if (-not $NoWorker) {
    Write-Host "==> Starting Celery worker (solo pool)..." -ForegroundColor Cyan
    $beatSchedule = Join-Path $dataRootShown "celerybeat-schedule"
    Start-Process -WorkingDirectory $api powershell -ArgumentList @(
        "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='plane-worker'; $commonPrefix `$env:Path='$toolsPath'; uv run celery -A plane worker -l info --pool=solo --concurrency=1"
    ) | Out-Null
    Write-Host "==> Starting Celery beat (daily automation/cleanup)..." -ForegroundColor Cyan
    Start-Process -WorkingDirectory $api powershell -ArgumentList @(
        "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='plane-beat'; $commonPrefix uv run celery -A plane beat -l info --schedule `"$beatSchedule`""
    ) | Out-Null
} else {
    Write-Host "==> Skipping worker/beat (-NoWorker)" -ForegroundColor Yellow
}

# ---- Workspace packages + web bundle (only when they are actually needed) ----
# apps/web imports @plane/* through their package.json "exports", which point
# at dist/ (e.g. @plane/constants -> dist/index.mjs). Turbo's "dev" task
# declares dependsOn ^build, but the dev server is started with a direct
# `pnpm --filter web dev`, which bypasses turbo - so build the package graph
# explicitly. Turbo caches outputs: first run ~90s, later runs ~2s.
$webIndex = Join-Path $root "apps\web\build\client\index.html"
$webBundleMissing = -not (Test-Path $webIndex)

if (-not $NoWeb) {
    if ($DevWeb -or $webBundleMissing) {
        Write-Host "==> Building workspace packages (cached after the first run)..." -ForegroundColor Cyan
        & corepack pnpm exec turbo run build "--filter=web^..." --output-logs=errors-only
        if ($LASTEXITCODE -ne 0) {
            throw "workspace package build failed - web cannot start (see the log above)"
        }
    }
    if ((-not $DevWeb) -and $webBundleMissing) {
        Write-Host "==> Building web bundle for single-port mode (first run only, ~40s)..." -ForegroundColor Cyan
        & corepack pnpm --filter web build
        if ($LASTEXITCODE -ne 0) { throw "web bundle build failed (see the log above)" }
    }
    if (-not $DevWeb) {
        if (-not (Test-Path $webIndex)) {
            throw "web bundle missing at $webIndex - run rebuild-web.bat"
        }
        Write-Host ("==> Web bundle: " + (Split-Path $webIndex -Parent)) -ForegroundColor DarkCyan
    }
}

# ---- Web server ----
if ($DevWeb) {
    Write-Host "==> Starting web Vite dev server (http://localhost:3000)..." -ForegroundColor Cyan
    Start-Process -WorkingDirectory $root powershell -ArgumentList @(
        "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='plane-web'; `$env:Path='$toolsPath'; corepack pnpm --filter web dev"
    ) | Out-Null
} elseif (-not $NoWeb) {
    Write-Host "==> Web is served by Django itself (no extra process)" -ForegroundColor DarkCyan
} else {
    Write-Host "==> Skipping web (-NoWeb)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "================ Started ================" -ForegroundColor Green
if ($DevWeb) {
    Write-Host "Open in browser: http://localhost:3000  (Vite hot reload; first compile ~30-60s)" -ForegroundColor Green
} else {
    Write-Host "Open in browser: http://localhost:8000  (app + API on one port)" -ForegroundColor Green
}
Write-Host "Login: SINGLE_USER_EMAIL / SINGLE_USER_PASSWORD in .env.single-user"
Write-Host "Stop all: double-click stop.bat"
