$projectRoot = Split-Path -Parent $PSScriptRoot
$port = 48190

# Check server
$serverRunning = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $tcp.Connect("127.0.0.1", $port)
    if ($tcp.Connected) { $serverRunning = $true; $tcp.Close() }
} catch {}

if (-not $serverRunning) {
    $serveScript = Join-Path $projectRoot "scripts\serve-docs.mjs"
    Start-Process -FilePath "node" -ArgumentList "`"$serveScript`"" -WorkingDirectory $projectRoot -WindowStyle Hidden
    Start-Sleep -Milliseconds 600
}

$targetUrl = "http://127.0.0.1:$port/canvas"
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (Test-Path $edge) {
    Start-Process -FilePath $edge -ArgumentList "--app=`"$targetUrl`" --window-size=1440,900 --start-maximized"
} else {
    Start-Process $targetUrl
}
