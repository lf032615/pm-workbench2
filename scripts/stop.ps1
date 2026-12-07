# Plane single-user v5 - stop script
# Usage: double-click stop.bat

$ErrorActionPreference = "SilentlyContinue"
$root = $PSScriptRoot | Split-Path -Parent

# ---- Bundled toolchain (v5): locate python/node from tools\ for cleanup ----
. (Join-Path $root "tools\use-tools.ps1")
Use-BundledToolchain -Mode "runtime"

# ---- Parse .env for DATA_ROOT display (best effort) ----
$envFile = Join-Path $root ".env.single-user"
if (Test-Path $envFile) {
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
}
$dataRootShown = Join-Path $root "apps\api\data"
if ($env:DATA_ROOT) { $dataRootShown = $env:DATA_ROOT }

Write-Host "==> Stopping plane processes..." -ForegroundColor Cyan

# 1. Stop by window title (the four windows started by start.ps1)
Get-Process powershell -ErrorAction SilentlyContinue | Where-Object {
    $_.MainWindowTitle -in @("plane-api", "plane-worker", "plane-beat", "plane-web")
} | ForEach-Object {
    Write-Host "    Stopping $($_.MainWindowTitle)"
    # Stop child processes (python/node/celery) first, then close the window
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$($_.Id)" | ForEach-Object {
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
}

# 2. Fallback: by port (8000=API, 3000=web) and by process name (celery)
foreach ($port in 8000, 3000) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        try {
            $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
            if ($p -and $p.ProcessName -in @("python", "node")) {
                Write-Host "    Stopping $($p.ProcessName) (pid $($p.Id)) on port $port"
                Stop-Process -Id $p.Id -Force
            }
        } catch { }
    }
}
Get-Process celery -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Host "    Stopping celery (pid $($_.Id))"
    Stop-Process -Id $_.Id -Force
}

Write-Host ("Done. Your data in " + $dataRootShown + " is untouched.") -ForegroundColor Green
