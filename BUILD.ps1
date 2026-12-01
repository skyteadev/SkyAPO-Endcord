param(
    [string]$Version = "0.2.0",
    [switch]$SkipZip,
    [switch]$BuildNative,
    [string]$EndcordLoaderRoot = (Join-Path $PSScriptRoot "..\_worktrees\endcord-audio-api\android\loader"),
    [string]$AndroidSdk = $env:ANDROID_HOME
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$manifestPath = Join-Path $root "manifest.json"
$entryPath = Join-Path $root "index.js"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ is required." }
if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw "JDK 17+ is required for Kotlin DSP tests." }

& node --check $entryPath
if ($LASTEXITCODE -ne 0) { throw "JavaScript syntax check failed." }
Write-Output "JavaScript syntax: PASS"

& node --test (Join-Path $root "tests\plugin.test.cjs")
if ($LASTEXITCODE -ne 0) { throw "Plugin UI/bridge tests failed." }

$nativeRoot = Join-Path $root "native"
Push-Location $nativeRoot
try {
    & .\gradlew.bat testPcm --no-daemon --console=plain
    if ($LASTEXITCODE -ne 0) { throw "Synthetic PCM/DSP test task failed." }
} finally {
    Pop-Location
}

$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
if ($manifest.version -ne $Version) { throw "Manifest version $($manifest.version) does not match build version $Version." }
if ($manifest.name -notmatch 'EXPERIMENTAL') { throw "A release must remain labelled EXPERIMENTAL." }
if ($manifest.main -ne "index.js") { throw "Unexpected plugin entrypoint: $($manifest.main)" }
$entryText = [IO.File]::ReadAllText($entryPath).TrimEnd([char[]]"`r`n")
$entryBytes = [Text.Encoding]::UTF8.GetBytes($entryText + "`r`n")
$actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($entryBytes)).ToLowerInvariant()
if ($manifest.hash -notmatch '^[0-9a-f]{64}$' -or $manifest.hash -ne $actual) {
    throw "Manifest SHA-256 mismatch. Update manifest.json hash to $actual"
}
Write-Output "Hosted manifest SHA-256: PASS ($actual)"

if (-not $SkipZip) {
    $dist = Join-Path $root "dist"
    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    $zip = Join-Path $dist "SkyAPO-EC-v$Version.zip"
    if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
    $stage = Join-Path ([IO.Path]::GetTempPath()) ("skyapo-url-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        Copy-Item -LiteralPath $manifestPath -Destination $stage
        [IO.File]::WriteAllText((Join-Path $stage "index.js"), $entryText + "`r`n", [Text.UTF8Encoding]::new($false))
        Compress-Archive -Path (Join-Path $stage "manifest.json"),(Join-Path $stage "index.js") -DestinationPath $zip -CompressionLevel Optimal
    } finally {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
    $zipHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$zip.sha256", "$zipHash  $(Split-Path -Leaf $zip)", [Text.UTF8Encoding]::new($false))
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
        $members = @($archive.Entries | ForEach-Object FullName | Sort-Object)
        if (($members -join ",") -ne "index.js,manifest.json") { throw "URL plugin ZIP members are invalid: $($members -join ', ')" }
        $entry = $archive.GetEntry("index.js")
        $stream = $entry.Open()
        try {
            $memory = [IO.MemoryStream]::new()
            try {
                $stream.CopyTo($memory)
                $zipEntryHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($memory.ToArray())).ToLowerInvariant()
            } finally { $memory.Dispose() }
        } finally { $stream.Dispose() }
        if ($zipEntryHash -ne $manifest.hash) { throw "ZIP entrypoint does not match manifest hash." }
    } finally { $archive.Dispose() }
    Write-Output "URL plugin ZIP: PASS ($zipHash)"
}

if ($BuildNative) {
    $loader = (Resolve-Path -LiteralPath $EndcordLoaderRoot -ErrorAction Stop).Path
    $head = (& git -C $loader rev-parse HEAD).Trim()
    if ($head -notlike "b7dfd7140bd12e620f8ef473c93bc740f3df05a9*") {
        throw "Native experiment must be built from Endcord b7dfd71. Current base: $head"
    }
    $audioApi = Join-Path $loader "api\src\main\kotlin\io\github\revenge\xposed\api\AudioCapture.kt"
    if (-not (Test-Path -LiteralPath $audioApi)) { throw "The experimental API 1.2.2 audio-capture host patch is missing." }
    if (-not $AndroidSdk -or -not (Test-Path -LiteralPath (Join-Path $AndroidSdk "platforms\android-37.0\android.jar"))) {
        throw "Android SDK platform 37 is required. Set -AndroidSdk."
    }
    $d8 = Join-Path $AndroidSdk "build-tools\36.0.0\d8.bat"
    if (-not (Test-Path -LiteralPath $d8)) { throw "D8 is missing: $d8" }

    $sourceRoot = Join-Path $root "native\src"
    $kotlinRoot = Join-Path $loader "skyapo-plugin\src\main\kotlin"
    $pluginPackage = Join-Path $kotlinRoot "io\github\skyapo\plugin"
    $dspPackage = Join-Path $kotlinRoot "sky\micgain"
    New-Item -ItemType Directory -Force -Path $pluginPackage,$dspPackage | Out-Null
    foreach ($name in @("SkyApoNative.kt", "SkyApoProcessor.kt", "AndroidMusicDecoder.kt")) {
        Copy-Item -LiteralPath (Join-Path $sourceRoot $name) -Destination $pluginPackage -Force
    }
    foreach ($name in @("SkyMixer.kt", "Pcm16Gain.kt", "PcmRingBuffer.kt", "PresetCatalog.kt", "PcmWavDecoder.kt")) {
        Copy-Item -LiteralPath (Join-Path $sourceRoot $name) -Destination $dspPackage -Force
    }

    $java = (Get-Command java).Source
    $env:JAVA_HOME = Split-Path (Split-Path $java -Parent) -Parent
    $env:ANDROID_HOME = $AndroidSdk
    Push-Location $loader
    try {
        & .\gradlew.bat :skyapo-plugin:assembleDebug :app:assembleDebug --no-daemon
        if ($LASTEXITCODE -ne 0) { throw "Experimental native host/plugin build failed." }
    } finally { Pop-Location }

    $aar = Join-Path $loader "skyapo-plugin\build\outputs\aar\skyapo-plugin-debug.aar"
    $hostApk = Join-Path $loader "app\build\outputs\apk\debug\app-debug.apk"
    if (-not (Test-Path $aar) -or -not (Test-Path $hostApk)) { throw "Gradle did not produce the experimental artifacts." }
    $dist = Join-Path $root "dist"
    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    $nativeStage = Join-Path ([IO.Path]::GetTempPath()) ("skyapo-native-" + [guid]::NewGuid().ToString("N"))
    $aarStage = Join-Path $nativeStage "aar"
    $dexStage = Join-Path $nativeStage "dex"
    $pluginStage = Join-Path $nativeStage "plugin"
    New-Item -ItemType Directory -Force -Path $aarStage,$dexStage,$pluginStage | Out-Null
    try {
        Expand-Archive -LiteralPath $aar -DestinationPath $aarStage -Force
        & $d8 --min-api 24 --lib (Join-Path $AndroidSdk "platforms\android-37.0\android.jar") --output $dexStage (Join-Path $aarStage "classes.jar")
        if ($LASTEXITCODE -ne 0) { throw "D8 failed to package the Android plugin classes." }
        $androidStage = Join-Path $pluginStage "android"
        New-Item -ItemType Directory -Force -Path $androidStage | Out-Null
        $dexJar = Join-Path $nativeStage "skyapo.dex.jar"
        Compress-Archive -LiteralPath (Join-Path $dexStage "classes.dex") -DestinationPath $dexJar -CompressionLevel Optimal
        Copy-Item -LiteralPath $dexJar -Destination (Join-Path $androidStage "skyapo.dex.jar")
        Copy-Item -LiteralPath $entryPath -Destination $pluginStage
        $nativeManifest = [ordered]@{
            format = 1
            id = "skyapo.ec"
            name = "SkyAPO-EC Full Sky Mic Gain Port (Experimental)"
            description = "Development-only native PCM experiment. Requires the separate Endcord audio API 1.2.2 host patch; not compatible with Endcord Official."
            author = "SkyAPO-EC contributors"
            version = $Version
            dependencies = [ordered]@{
                "revenge.api" = [ordered]@{ version = "1.2.2" }
                discord = [ordered]@{ version = "*" }
            }
            dist = [ordered]@{
                script = "index.js"
                android = [ordered]@{ path = "android/skyapo.dex.jar"; class = "io.github.skyapo.plugin.SkyApoNative" }
            }
        }
        [IO.File]::WriteAllText((Join-Path $pluginStage "manifest.json"), (($nativeManifest | ConvertTo-Json -Depth 8) + "`n"), [Text.UTF8Encoding]::new($false))
        $nativeZip = Join-Path $dist "SkyAPO-EC-v$Version-native-debug.zip"
        if (Test-Path -LiteralPath $nativeZip) { Remove-Item -LiteralPath $nativeZip -Force }
        Compress-Archive -Path (Join-Path $pluginStage "manifest.json"),(Join-Path $pluginStage "index.js"),(Join-Path $pluginStage "android\skyapo.dex.jar") -DestinationPath $nativeZip -CompressionLevel Optimal
        $nativeArchive = [IO.Compression.ZipFile]::OpenRead($nativeZip)
        try {
            $members = @($nativeArchive.Entries | ForEach-Object FullName | Sort-Object)
            if (($members -join ",") -ne "android/skyapo.dex.jar,index.js,manifest.json") { throw "Native ZIP members are invalid: $($members -join ', ')" }
            $jarEntry = $nativeArchive.GetEntry("android/skyapo.dex.jar")
            $nested = [IO.Compression.ZipArchive]::new($jarEntry.Open(), [IO.Compression.ZipArchiveMode]::Read)
            try { if (-not $nested.GetEntry("classes.dex")) { throw "Native plugin archive has no classes.dex." } }
            finally { $nested.Dispose() }
        } finally { $nativeArchive.Dispose() }
        $nativeHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $nativeZip).Hash.ToLowerInvariant()
        [IO.File]::WriteAllText("$nativeZip.sha256", "$nativeHash  $(Split-Path -Leaf $nativeZip)", [Text.UTF8Encoding]::new($false))
        Write-Output "Native debug ZIP structure and DEX: PASS ($nativeHash)"
        Write-Output "Experimental loader APK: $hostApk"
        Write-Output "The custom host/API is test-only; no installation or transmitted audio validation was performed."
    } finally {
        Remove-Item -LiteralPath $nativeStage -Recurse -Force
    }
}
