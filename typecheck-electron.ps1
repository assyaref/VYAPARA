$ErrorActionPreference = 'Stop'
$projectRoot = 'd:\PROJECT - FullStack Developer\PROGRESS\VYAPARA POS Windows Desktop hybird'
Set-Location $projectRoot
$venv = Join-Path $projectRoot '.venv'
& $venv\Scripts\Activate.ps1
Write-Host 'venv activated'
$tsc = Join-Path $projectRoot 'node_modules\.bin\tsc.exe'
& $tsc --noEmit -p apps/desktop/tsconfig.electron.json