# Trust the VYAPARA code-signing certificate (CN=assyaref.dev) on this PC.
#
# The installer is signed with a self-signed certificate. Run this once per cashier PC,
# as Administrator, BEFORE installing so that:
#   - Windows shows "assyaref.dev" as a verified publisher, and
#   - auto-update can verify future updates (electron-updater checks the publisher).
#
# Usage (PowerShell as Administrator):
#   powershell -ExecutionPolicy Bypass -File install-cert.ps1
$ErrorActionPreference = 'Stop'
$cer = Join-Path $PSScriptRoot 'assyaref-dev-codesign.cer'
$expectedThumbprint = '40FFEB39AEC0D4E1B76C4FE72EA6A7FF6CA1C4F4'

$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($cer)
if ($cert.Thumbprint -ne $expectedThumbprint) {
  throw "Sertifikat tidak cocok (thumbprint $($cert.Thumbprint)). Jangan dipasang."
}
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPublisher | Out-Null
Write-Host "Sertifikat $($cert.Subject) dipercaya di PC ini (berlaku s/d $($cert.NotAfter.ToString('yyyy-MM-dd')))."
