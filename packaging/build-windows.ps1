# Builds the portable Windows zip: node.exe + app + launchers. No install needed on the target PC.
# Usage (from repo root, after `npm ci --omit=dev`):  pwsh packaging/build-windows.ps1 [-Version v1.0.0]
param([string]$Version = "dev")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$name = "BTC-Times-Gate-$Version-windows-x64"
$dist = Join-Path $root "dist"
$out = Join-Path $dist $name
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force -Path "$out\node", "$out\app", "$out\data" | Out-Null

Copy-Item (Get-Command node).Source "$out\node\node.exe"
foreach ($item in "src", "public", "assets", "node_modules", "package.json", "LICENSE", "README.md") {
  Copy-Item -Recurse (Join-Path $root $item) "$out\app\$item"
}
Copy-Item (Join-Path $PSScriptRoot "windows\*") $out

$zip = Join-Path $dist "$name.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path $out -DestinationPath $zip
Write-Host "Built $zip"
