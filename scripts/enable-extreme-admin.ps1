$ErrorActionPreference = 'Stop'
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit 0
}

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  MASTER EXTREME (B+A) - 1-TIME ADMIN & NVMe SWAP INSTALLER" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan

$exeInstalled = "C:\Users\HP\AppData\Local\Programs\Master Cloud\resources\app.asar.unpacked\scripts\bin\master-ram-win32.exe"
$exeWorkspace = "d:\Im Share X\Master Cloud\scripts\bin\master-ram-win32.exe"
$win32Exe = if (Test-Path $exeInstalled) { $exeInstalled } elseif (Test-Path $exeWorkspace) { $exeWorkspace } else { throw "master-ram-win32.exe not found!" }

$userDataDir = Join-Path $env:USERPROFILE ".mastercloud"
if (-not (Test-Path $userDataDir)) { New-Item -ItemType Directory -Path $userDataDir -Force | Out-Null }
$taskOutFile = Join-Path $userDataDir "last-admin-balance.json"

Write-Host "[1/4] Ensuring Windows Memory Compression is active..." -ForegroundColor Yellow
try { Enable-MMAgent -MemoryCompression -ErrorAction SilentlyContinue } catch {}

Write-Host "[2/4] Configuring 8192 MB (8 GB) NVMe Swap on D:\pagefile.sys..." -ForegroundColor Yellow
$dVol = Get-Volume -DriveLetter 'D' -ErrorAction SilentlyContinue
$targetDrive = if ($dVol -and $dVol.FileSystem -in @('NTFS', 'ReFS') -and ($dVol.SizeRemaining / 1MB) -ge 9728) { 'D:' } else { 'C:' }
$pagefilePath = "$targetDrive\pagefile.sys"

$cs = Get-CimInstance Win32_ComputerSystem
if ($cs.AutomaticManagedPagefile) {
    Set-CimInstance -InputObject $cs -Property @{ AutomaticManagedPagefile = $false }
}
if ($targetDrive -ne 'C:') {
    $cPf = Get-CimInstance Win32_PageFileSetting -Filter "Name='C:\\pagefile.sys'" -ErrorAction SilentlyContinue
    if (-not $cPf) {
        New-CimInstance -ClassName Win32_PageFileSetting -Property @{ Name = 'C:\pagefile.sys'; InitialSize = 0; MaximumSize = 0 } -ErrorAction SilentlyContinue | Out-Null
    }
}
$pfFilter = "Name='" + $pagefilePath.Replace('\', '\\') + "'"
$existingPf = Get-CimInstance Win32_PageFileSetting -Filter $pfFilter -ErrorAction SilentlyContinue
if ($existingPf) {
    Set-CimInstance -InputObject $existingPf -Property @{ InitialSize = 8192; MaximumSize = 8192 }
} else {
    New-CimInstance -ClassName Win32_PageFileSetting -Property @{ Name = $pagefilePath; InitialSize = 8192; MaximumSize = 8192 } | Out-Null
}
Write-Host "  -> Configured $pagefilePath (8192 MB)" -ForegroundColor Green

Write-Host "[3/4] Registering MasterRamAdminBalancer Scheduled Task (Zero-UAC future runs)..." -ForegroundColor Yellow
$taskArgs = "balance --target=20 --aggressive --demote-bg --min-mb=12 --out=`"$taskOutFile`""
$action = New-ScheduledTaskAction -Execute $win32Exe -Argument $taskArgs
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName 'MasterRamAdminBalancer' -Action $action -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 'MasterRamAdminBalancer'
Write-Host "  -> MasterRamAdminBalancer installed & triggered." -ForegroundColor Green

Write-Host "[4/4] Running initial Elevated Master Extreme + Standby Cache Wipe..." -ForegroundColor Yellow
$raw = & $win32Exe master-extreme --target=20 --aggressive
Write-Host $raw -ForegroundColor Gray

Write-Host ""
Write-Host "Active Windows Pagefiles:" -ForegroundColor Cyan
Get-CimInstance Win32_PageFileUsage | Select-Object Name, AllocatedBaseSize, CurrentUsage | Format-Table -AutoSize
Write-Host "ALL DONE! Master Extreme Admin Standby Wipe + 8 GB NVMe Swap are now active." -ForegroundColor Green
Start-Sleep -Seconds 6
