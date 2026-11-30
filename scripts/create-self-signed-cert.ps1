# Creates a self-signed code-signing certificate for local installer builds.
#
# A self-signed certificate does NOT remove the Windows SmartScreen warning for other people,
# because their machine has no reason to trust your certificate. It does make the signer name
# consistent, lets you test signed builds end to end, and documents the exact steps needed once
# you buy a real certificate: only the .pfx and password change.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts/create-self-signed-cert.ps1
#   npm run dist:win
#
# Never commit the generated .pfx or its password.

param(
  [string]$Subject = 'CN=SCORM Canva Studio (self-signed)',
  [string]$OutFile = 'build/scorm-canva-selfsigned.pfx',
  [string]$Password = 'scorm-canva-dev'
)

$ErrorActionPreference = 'Stop'

$cert = New-SelfSignedCertificate `
  -Type CodeSigningCert `
  -Subject $Subject `
  -KeyUsage DigitalSignature `
  -FriendlyName 'SCORM Canva Studio (self-signed)' `
  -CertStoreLocation 'Cert:\CurrentUser\My' `
  -NotAfter (Get-Date).AddYears(2)

$securePassword = ConvertTo-SecureString -String $Password -Force -AsPlainText
$directory = Split-Path -Parent $OutFile
if (-not (Test-Path $directory)) { New-Item -ItemType Directory -Path $directory | Out-Null }

Export-PfxCertificate -Cert $cert -FilePath $OutFile -Password $securePassword | Out-Null

Write-Host "Certificate written to $OutFile"
Write-Host ""
Write-Host "Sign future builds with:"
Write-Host "  `$env:CSC_LINK='$((Resolve-Path $OutFile).Path)'"
Write-Host "  `$env:CSC_KEY_PASSWORD='$Password'"
Write-Host "  npm run dist:win"
Write-Host ""
Write-Host "To trust it on THIS machine only (for testing):"
Write-Host "  Import-PfxCertificate -FilePath '$OutFile' -CertStoreLocation Cert:\CurrentUser\Root"
