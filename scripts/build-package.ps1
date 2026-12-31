# Build the portable distribution ("green package") for non-developers.
#
#   powershell -ExecutionPolicy Bypass -File scripts\build-package.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\build-package.ps1 -RebuildWeb -Zip
#
# Output: dist\PlanePM\  (and dist\PlanePM-<version>.zip with -Zip)
#
# The package is self-contained: Python runtime + installed backend
# dependencies + prebuilt web bundle + the app itself + start/stop/backup
# scripts. Nothing to install, nothing to download, no .env file. The user
# unzips and double-clicks start.bat.
#
# Layout of dist\PlanePM:
#   app\       copy of apps\api (without .venv / data / caches)
#   app\runtime\   backend dependencies (site-packages of the dev venv)
#   python\    bundled Python runtime (tools\python)
#   web\       prebuilt web bundle (apps\web\build\client)
#   scripts\   start / stop / backup
#   start.bat, stop.bat, backup.bat, README.txt
param(
    [string]$Out = "dist\PlanePM",
    [switch]$RebuildWeb,
    [switch]$Zip
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot | Split-Path -Parent
Set-Location $root
$outDir = Join-Path $root $Out

function Copy-Tree($source, $target, $excludeNames, $excludePaths, $excludeFiles) {
    # /XD takes directory names (matched at any depth) and/or full paths.
    $xd = @($excludeNames) + @($excludePaths | ForEach-Object { Join-Path $source $_ })
    $args = @($source, $target, "/MIR", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:1", "/W:1")
    if ($xd.Count -gt 0) { $args += "/XD"; $args += $xd }
    if ($excludeFiles.Count -gt 0) { $args += "/XF"; $args += $excludeFiles }
    & robocopy @args | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($source -> $target), exit $LASTEXITCODE" }
}

# ---- 0. Prerequisites --------------------------------------------------------
$venvSite = Join-Path $root "apps\api\.venv/Lib/site-packages"
$pythonDir = Join-Path $root "tools\python"
$webBuild = Join-Path $root "apps\web\build\client"
foreach ($p in @($venvSite, $pythonDir, $webBuild)) {
    if (-not (Test-Path $p)) { throw "Missing $p - run setup.bat once on this developer machine first." }
}

# ---- 1. Web bundle -----------------------------------------------------------
if ($RebuildWeb -or -not (Test-Path (Join-Path $webBuild "index.html"))) {
    Write-Host "==> Building web bundle..." -ForegroundColor Cyan
    & corepack pnpm --filter web build
    if ($LASTEXITCODE -ne 0) { throw "web build failed" }
}

# ---- 2. Output folder (synced in place with robocopy /MIR; never deleted) ----
# A user may have a terminal sitting in the folder or their data\ next to it, so
# the folder itself is not removed - each section below is mirrored instead.
Write-Host "==> Preparing $outDir" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

# ---- 3. App code (no venv, no local data, no caches) -------------------------
Write-Host "==> Copying app" -ForegroundColor Cyan
Copy-Tree (Join-Path $root "apps\api") (Join-Path $outDir "app") `
    @("__pycache__") @(".venv", "data", ".pytest_cache", ".ruff_cache", "static-assets", "tests") `
    @("*.pyc", "*.pyo", ".env", ".env.*", ".coverage")

# whitenoise warns on every request when the collected-static folder is
# absent; the single-user build ships no collected static, so give it an empty one.
New-Item -ItemType Directory -Path (Join-Path $outDir "app\plane\static-assets\collected-static") -Force | Out-Null

# ---- 4. Backend dependencies: site-packages of the dev venv ----------------
# The dev venv points at a user-profile Python (uv-managed), which other
# machines do not have. Only the packages are taken; the package's own python
# loads them through PYTHONPATH (set in scripts\start.ps1), so the folder can
# live anywhere. Keep *.dist-info (importlib.metadata needs it); drop test
# tooling and bytecode caches.
Write-Host "==> Copying backend dependencies" -ForegroundColor Cyan
Copy-Tree $venvSite (Join-Path $outDir "app\runtime") `
    @("__pycache__", "_pytest", "pytest", "py", "tests") @() `
    @("*.pyc", "*.pth")

# ---- 5. Python runtime + web bundle ----------------------------------------
Write-Host "==> Copying Python runtime and web bundle" -ForegroundColor Cyan
Copy-Tree $pythonDir (Join-Path $outDir "python") @("__pycache__") @() @("*.pyc", "python-3.12.10-amd64.exe")
Copy-Tree $webBuild (Join-Path $outDir "web") @() @() @()

# ---- 6. Scripts + readme ----------------------------------------------------
Write-Host "==> Copying start/stop/backup scripts" -ForegroundColor Cyan
New-Item -ItemType Directory -Path (Join-Path $outDir "scripts") -Force | Out-Null
Copy-Item -Path (Join-Path $root "scripts\package\*.ps1") -Destination (Join-Path $outDir "scripts") -Force
Copy-Item -Path (Join-Path $root "scripts\package\*.bat") -Destination $outDir -Force
Copy-Item -Path (Join-Path $root "scripts\package\README.txt") -Destination $outDir -Force

# ---- 6b. Pre-compile bytecode ------------------------------------------------
# Without this, the first start on a new machine compiles ~20k .py files
# (stdlib + Django + app) while Windows Defender scans every new file: the
# window sits on "Checking database..." for minutes with no output. Doing it
# here moves that cost to the build machine.
Write-Host "==> Pre-compiling bytecode" -ForegroundColor Cyan
# Python logs progress on stderr; under "Stop" PowerShell 5.1 turns a
# redirected stderr line into a terminating error, so the native steps below
# run with "Continue" and check $LASTEXITCODE themselves.
$ErrorActionPreference = "Continue"
$pkgPython = Join-Path $outDir "python\python.exe"
# A developer shell may set PYTHONPYCACHEPREFIX (pyc redirected elsewhere) -
# clear it so the caches land inside the package.
$env:PYTHONPATH = ""
$env:PYTHONPYCACHEPREFIX = ""
& $pkgPython -m compileall -q -j 0 (Join-Path $outDir "python\Lib") (Join-Path $outDir "app\runtime") (Join-Path $outDir "app\plane") 2>&1 | Select-Object -Last 3
if ($LASTEXITCODE -ne 0) { throw "compileall failed (exit $LASTEXITCODE)" }
Write-Host "    done" -ForegroundColor DarkCyan

# ---- 6c. Pre-migrated database template --------------------------------------
# Applying ~100 migrations on a fresh machine takes 2-3 minutes (SQLite
# fsync per migration while Defender watches). The schema does not depend on
# the user's data, so it is built here once; start.ps1 copies it on first run
# and then only runs `migrate` as a no-op / for later upgrades.
Write-Host "==> Pre-building database schema" -ForegroundColor Cyan
$tplRoot = Join-Path $outDir "data-template"
if (Test-Path $tplRoot) { Remove-Item -LiteralPath $tplRoot -Recurse -Force }
$env:DJANGO_SETTINGS_MODULE = "plane.settings.single_user"
$env:DATA_ROOT = $tplRoot
$env:WEB_BUILD_DIR = Join-Path $outDir "web"
$env:DEBUG = "0"
$env:PYTHONPATH = Join-Path $outDir "app\runtime"   # same as the package start script
Push-Location (Join-Path $outDir "app")
try {
    & $pkgPython manage.py migrate --noinput 2>&1 | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0) { throw "template migrate failed (exit $LASTEXITCODE)" }
    # Fold the WAL back into the main file so the template is a single copyable file.
    & $pkgPython -c "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print(c.execute('PRAGMA wal_checkpoint(TRUNCATE)').fetchone()); c.close()" (Join-Path $tplRoot "plane.sqlite3") | Out-Null
} finally {
    Pop-Location
}
Get-ChildItem $tplRoot | Where-Object { $_.Name -ne "plane.sqlite3" } | Remove-Item -Recurse -Force
$ErrorActionPreference = "Stop"

# ---- 7. Zip -----------------------------------------------------------------
$size = (Get-ChildItem $outDir -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host ("==> Package ready: {0}  ({1:N0} MB)" -f $outDir, ($size / 1MB)) -ForegroundColor Green
if ($Zip) {
    $zipPath = Join-Path (Split-Path $outDir -Parent) ("PlanePM-" + (Get-Date -Format "yyyyMMdd-HHmm") + ".zip")
    if (Test-Path $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    Compress-Archive -Path $outDir -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Host ("==> Zip: {0}  ({1:N0} MB)" -f $zipPath, ((Get-Item $zipPath).Length / 1MB)) -ForegroundColor Green
}
