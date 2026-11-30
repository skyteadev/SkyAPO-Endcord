param(
    [string]$Version = "0.1.0",
    [switch]$SkipZip
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$manifestPath = Join-Path $root "manifest.json"
$entryPath = Join-Path $root "index.js"
$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
$entryText = [IO.File]::ReadAllText($entryPath).TrimEnd([char[]]"`r`n")
$entryBytes = [Text.Encoding]::UTF8.GetBytes($entryText + "`r`n")
$actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($entryBytes)).ToLowerInvariant()
if ($manifest.hash -ne $actual) { throw "manifest hash mismatch: expected $($manifest.hash), actual $actual" }
if ($manifest.main -ne "index.js") { throw "Unexpected plugin main file: $($manifest.main)" }
if ($manifest.hash -notmatch '^[0-9a-f]{64}$') { throw "Manifest hash is not SHA-256 hex" }
Write-Output "Manifest and entrypoint SHA-256: PASS ($actual)"
if ($SkipZip) { exit 0 }
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$zip = Join-Path $dist "SkyAPO-EC-v$Version.zip"
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
$stage = Join-Path ([IO.Path]::GetTempPath()) ("skyapo-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    Copy-Item -LiteralPath $manifestPath -Destination $stage
    [IO.File]::WriteAllText((Join-Path $stage "index.js"), $entryText + "`r`n", [Text.UTF8Encoding]::new($false))
    Compress-Archive -Path (Join-Path $stage "manifest.json"),(Join-Path $stage "index.js") -DestinationPath $zip -CompressionLevel Optimal
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
$sha = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$zip.sha256" -Value "$sha  $(Split-Path -Leaf $zip)" -NoNewline
Write-Output "Plugin ZIP: $zip"
Write-Output "Plugin ZIP SHA-256: $sha"

