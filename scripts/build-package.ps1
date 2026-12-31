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

# ---- 2. Fresh output folder --------------------------------------------------
Write-Host "==> Preparing $outDir" -ForegroundColor Cyan
if (Test-Path $outDir) { Remove-Item -LiteralPath $outDir -Recurse -Force }
New-Item -ItemType Directory -Path $outDir | Out-Null

# ---- 3. App code (no venv, no local data, no caches) -------------------------
Write-Host "==> Copying app" -ForegroundColor Cyan
Copy-Tree (Join-Path $root "apps\api") (Join-Path $outDir "app") `
    @("__pycache__") @(".venv", "data", ".pytest_cache", ".ruff_cache", "static-assets", "tests") `
    @("*.pyc", "*.pyo", ".env", ".env.*", ".coverage")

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
New-Item -ItemType Directory -Path (Join-Path $outDir "scripts") | Out-Null
Copy-Item -Path (Join-Path $root "scripts\package\*.ps1") -Destination (Join-Path $outDir "scripts") -Force
Copy-Item -Path (Join-Path $root "scripts\package\*.bat") -Destination $outDir -Force
Copy-Item -Path (Join-Path $root "scripts\package\README.txt") -Destination $outDir -Force

# ---- 7. Zip -----------------------------------------------------------------
$size = (Get-ChildItem $outDir -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host ("==> Package ready: {0}  ({1:N0} MB)" -f $outDir, ($size / 1MB)) -ForegroundColor Green
if ($Zip) {
    $zipPath = Join-Path (Split-Path $outDir -Parent) ("PlanePM-" + (Get-Date -Format "yyyyMMdd-HHmm") + ".zip")
    if (Test-Path $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    Compress-Archive -Path $outDir -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Host ("==> Zip: {0}  ({1:N0} MB)" -f $zipPath, ((Get-Item $zipPath).Length / 1MB)) -ForegroundColor Green
}
