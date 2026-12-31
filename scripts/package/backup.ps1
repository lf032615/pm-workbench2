# PlanePM portable edition - backup
# Copies the database and uploads into a zip next to this package folder.
# Stop the app first (stop.bat): copying SQLite while it is being written
# can produce an inconsistent copy.
param(
    [int]$Port = 8000
)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot | Split-Path -Parent
$data = Join-Path $root "data"
$db = Join-Path $data "plane.sqlite3"

if (-not (Test-Path $db)) { throw "No database found at $db - nothing to back up." }
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "PlanePM is still running on port $Port. Double-click stop.bat first, then backup."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$out = Join-Path (Split-Path $root -Parent) ("PlanePM-backup-$stamp.zip")
$items = @($db)
$uploads = Join-Path $data "uploads"
if (Test-Path $uploads) { $items += $uploads }
Compress-Archive -Path $items -DestinationPath $out -CompressionLevel Optimal
$size = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "Backup written: $out ($size MB)"
Write-Host "To restore: stop the app, unzip into the data folder, start again."
