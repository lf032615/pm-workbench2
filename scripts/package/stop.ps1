# PlanePM portable edition - stop
# Stops the server listening on the port (default 8000).
param(
    [int]$Port = 8000
)
$conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $conns) {
    Write-Host "Nothing is running on port $Port."
    exit 0
}
foreach ($c in $conns) {
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
}
Write-Host "Stopped PlanePM (port $Port)."
