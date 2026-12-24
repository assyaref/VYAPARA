$baseDir = "D:\PROJECT - FullStack Developer\PROGRESS\VYAPARA POS Windows Desktop hybird";
$env:ELECTRON_ENTRY="apps/desktop/out/main/main.js";
$p = Start-Process -FilePath "node_modules\electron\dist\electron.exe" -ArgumentList ". --no-sandbox --remote-debugging-port=9222" -WorkingDirectory $baseDir -WindowStyle Normal -PassThru;
Write-Host "Launched Electron PID: $($p.Id)";
Start-Sleep -Seconds 8;

# Get the list of pages/tabs via CDP
$pagesUrl = "http://127.0.0.1:9222/json/list";
try {
  $pages = Invoke-RestMethod -Uri $pagesUrl -TimeoutSec 10;
  $mainPage = $pages | Where-Object { $_.type -eq "page" } | Select-Object -First 1;
  if ($mainPage) {
    Write-Host "Found page: $($mainPage.title)";
    Write-Host "WebSocket URL: $($mainPage.webSocketDebuggerUrl)";
  } else {
    Write-Host "No page found";
  }
} catch {
  Write-Host "CDP not available: $($_.Exception.Message)";
}
