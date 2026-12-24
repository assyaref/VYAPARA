param($TempProfile = $null)

$projectRoot = 'd:\PROJECT - FullStack Developer\PROGRESS\VYAPARA POS Windows Desktop hybird'
$nodeBin = Join-Path $projectRoot 'node_modules\.bin\electron.exe'
$entryFile = Join-Path $projectRoot 'apps/desktop/out/main/main.js'

if (-not $TempProfile) {
    $TempPath = [System.IO.Path]::GetTempPath()
    $TempProfile = Join-Path $TempPath 'vyapara-electron-test'
    if (Test-Path $TempProfile) {
        Remove-Item $TempProfile -Recurse -Force
    }
    New-Item -ItemType Directory -Path $TempProfile | Out-Null
}

Write-Host "Launching Electron with user-data-dir: $TempProfile"
Write-Host "Electron binary: $nodeBin"
Write-Host "Entry file: $entryFile"

# Use & operator with properly quoted paths
$cmd = "& `"$nodeBin`" `"$entryFile`" --no-sandbox --user-data-dir=$TempProfile"
Write-Host "Command: $cmd"

$process = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", $cmd -WorkingDirectory $projectRoot -WindowStyle Normal -PassThru

Write-Host "Electron PID: $($process.Id)"

# Wait for app to initialize
Start-Sleep -Seconds 15

# Check if process is still running
if (Get-Process -Id $process.Id -ErrorAction SilentlyContinue) {
    Write-Host "Electron is still running after 15 seconds"
} else {
    Write-Host "Electron has exited"
}