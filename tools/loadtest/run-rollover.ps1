# Runs the UTC-rollover load test (issue #59) with k6 in Docker against the local
# Compose stack. Local seed only; never point this at staging or production.
#
#   docker compose up --build -d
#   ./tools/loadtest/run-rollover.ps1 -Now                 # rehearsal, starts at once
#   ./tools/loadtest/run-rollover.ps1                      # waits for 00:00 UTC
#   ./tools/loadtest/run-rollover.ps1 -Players 500 -WindowSeconds 60
#
# Without -Now the script waits until WindowSeconds/2 before the next 00:00 UTC, so
# the arrival window is centred on the date change. While k6 runs it samples
# PostgreSQL connections and container CPU, and prints the peaks afterwards.
param(
    [int]$Players = 200,
    [int]$WindowSeconds = 60,
    [int]$P95Ms = 1000,
    [switch]$Now,
    [string]$Network = "park-the-bus_default"
)

$ErrorActionPreference = "Stop"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "../..")
Set-Location $repoRoot

# The stack must be up and ready through the proxy.
try {
    $ready = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:8080/backend/health/ready" -TimeoutSec 5
    if ($ready.StatusCode -ne 200) { throw "ready returned $($ready.StatusCode)" }
} catch {
    throw "The stack is not ready at http://localhost:8080 ($_). Run: docker compose up --build -d"
}

if (-not $Now) {
    $utcNow = [DateTime]::UtcNow
    $midnight = $utcNow.Date.AddDays(1)
    $start = $midnight.AddSeconds(-$WindowSeconds / 2)
    $wait = ($start - $utcNow).TotalSeconds
    Write-Host ("Waiting {0:N0} s; k6 starts at {1:HH:mm:ss} UTC, date changes at 00:00:00 UTC." -f $wait, $start)
    Start-Sleep -Seconds ([Math]::Max(0, [Math]::Ceiling($wait)))
}

# Sample database connections and container CPU while the test runs.
$sampler = Start-Job -ArgumentList $repoRoot -ScriptBlock {
    param($root)
    Set-Location $root
    $samples = @()
    while ($true) {
        $conn = docker compose exec -T db psql -U postgres -d park_the_bus -t -A -c "SELECT count(*) FROM pg_stat_activity WHERE datname = 'park_the_bus'" 2>$null
        $stats = docker stats --no-stream --format "{{.Name}};{{.CPUPerc}};{{.MemUsage}}" 2>$null
        $samples += [pscustomobject]@{ Connections = [int]("$conn".Trim()); Stats = $stats }
        $samples | ConvertTo-Json -Depth 4 -Compress | Set-Content -Path (Join-Path $env:TEMP "ptb-loadtest-samples.json")
    }
}

Write-Host "Starting k6: $Players players over $WindowSeconds s (p95 budget $P95Ms ms)"
docker run --rm -i --network $Network `
    -e BASE_URL=http://proxy `
    -e PLAYERS=$Players -e WINDOW_SECONDS=$WindowSeconds -e P95_MS=$P95Ms `
    -v "${repoRoot}/tools/loadtest:/scripts:ro" `
    grafana/k6 run /scripts/rollover.js
$k6Exit = $LASTEXITCODE

Stop-Job $sampler | Out-Null
Remove-Job $sampler -Force | Out-Null

$file = Join-Path $env:TEMP "ptb-loadtest-samples.json"
if (Test-Path $file) {
    $samples = Get-Content $file -Raw | ConvertFrom-Json
    if ($samples -isnot [array]) { $samples = @($samples) }
    $peakConn = ($samples | Measure-Object -Property Connections -Maximum).Maximum
    Write-Host ""
    Write-Host "Peak PostgreSQL connections sampled: $peakConn"
    $cpu = @{}
    foreach ($s in $samples) {
        foreach ($line in @($s.Stats)) {
            $p = "$line".Split(";")
            if ($p.Count -lt 3 -or -not $p[0].StartsWith("park-the-bus-")) { continue }
            $v = [double]($p[1].TrimEnd("%"))
            if (-not $cpu.ContainsKey($p[0]) -or $v -gt $cpu[$p[0]]) { $cpu[$p[0]] = $v }
        }
    }
    Write-Host "Peak container CPU (%, sampled):"
    $cpu.GetEnumerator() | Sort-Object Name | ForEach-Object { Write-Host ("  {0,-24} {1,7:N1}" -f $_.Name, $_.Value) }
    Remove-Item $file -Force
}

exit $k6Exit
