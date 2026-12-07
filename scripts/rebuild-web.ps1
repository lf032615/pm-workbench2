# Plane single-user v7 - rebuild the web bundle served by Django
# Usage: double-click rebuild-web.bat (after editing anything under apps/web)
# Then just refresh the browser - stop.bat / start.bat are not required.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot | Split-Path -Parent

. (Join-Path $root "tools\use-tools.ps1")
Use-BundledToolchain -Mode "runtime"

$webIndex = Join-Path $root "apps\web\build\client\index.html"

Write-Host "==> [1/2] Workspace packages (turbo, cached)..." -ForegroundColor Cyan
& corepack pnpm exec turbo run build "--filter=web^..." --output-logs=errors-only
if ($LASTEXITCODE -ne 0) { throw "workspace package build failed" }

Write-Host "==> [2/2] Web bundle..." -ForegroundColor Cyan
& corepack pnpm --filter web build
if ($LASTEXITCODE -ne 0) { throw "web build failed" }

if (-not (Test-Path $webIndex)) { throw "build finished but $webIndex is missing" }
$size = (Get-ChildItem (Split-Path $webIndex -Parent) -Recurse -File | Measure-Object -Property Length -Sum).Sum
Write-Host ""
Write-Host ("Rebuilt: " + (Split-Path $webIndex -Parent)) -ForegroundColor Green
Write-Host ("Size    : " + [math]::Round($size / 1MB, 1) + " MB") -ForegroundColor Green
Write-Host "Refresh the browser at http://localhost:8000 (Ctrl+F5 if assets look stale)."
