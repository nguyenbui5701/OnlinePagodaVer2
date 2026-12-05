param(
    [ValidateRange(1024, 65535)][int]$ViewerPort = 5299,
    [ValidateRange(1024, 65535)][int]$GatewayPort = 5304,
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
$gateway = $PSScriptRoot
$viewer = (Resolve-Path (Join-Path $gateway '../../apps/v2-viewer')).Path
$node = (Get-Command node.exe).Source
$env:V2_VIEWER_PORT = [string]$ViewerPort
$env:V2_GATEWAY_PORT = [string]$GatewayPort

function npm-in([string]$place, [string[]]$npmArgs) {
    Push-Location $place
    try {
        & npm.cmd @npmArgs
        if ($LASTEXITCODE) { throw "npm $($npmArgs -join ' ') failed ($LASTEXITCODE)." }
    } finally { Pop-Location }
}

if (!(Test-Path (Join-Path $viewer 'node_modules/vite/bin/vite.js'))) { npm-in $viewer @('ci') }
if (!(Test-Path (Join-Path $gateway 'node_modules/tiktok-live-connector'))) { npm-in $gateway @('ci') }

$builtPort = Join-Path $viewer 'dist/.gateway-port'
$portChanged = !(Test-Path $builtPort) -or (Get-Content $builtPort -Raw).Trim() -ne "$GatewayPort"
if ($Build -or $portChanged) {
    $assets = @{
        'assets:p08' = @('r16', 'p08')
        'assets:p012b' = @('p012b')
        'assets:p012d' = @('p012d')
        'assets:r17b' = @('r17b')
        'assets:r18a' = @('r18a')
        'assets:b9' = @('b9')
    }
    foreach ($script in @('assets:p08','assets:p012b','assets:p012d','assets:r17b','assets:r18a','assets:b9')) {
        if ($assets[$script] | Where-Object { !(Test-Path (Join-Path $viewer "public/$_")) }) {
            npm-in $viewer @('run',$script)
        }
    }
    npm-in $viewer @('run','build')
    Set-Content -LiteralPath $builtPort -Value $GatewayPort -NoNewline
}

$logs = Join-Path $env:LOCALAPPDATA 'OnlinePagodaV2/logs'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$gatewayProcess = $null
$viewerProcess = $null
try {
    $gatewayProcess = Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory $gateway -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'gateway.out.log') -RedirectStandardError (Join-Path $logs 'gateway.err.log')
    $viewerProcess = Start-Process -FilePath $node -ArgumentList @('node_modules/vite/bin/vite.js','preview') -WorkingDirectory $viewer -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'viewer.out.log') -RedirectStandardError (Join-Path $logs 'viewer.err.log')
    Write-Host "Dashboard  http://127.0.0.1:$ViewerPort/dashboard/"
    Write-Host "OBS        http://127.0.0.1:$ViewerPort/overlay/"
    Write-Host 'Ctrl+C to stop'
    while (!$gatewayProcess.HasExited -and !$viewerProcess.HasExited) { Start-Sleep -Milliseconds 500 }
    throw "Viewer or Gateway stopped. See logs at $logs."
} finally {
    foreach ($process in @($gatewayProcess,$viewerProcess)) {
        if ($null -ne $process -and !$process.HasExited) { Stop-Process -Id $process.Id }
    }
}
