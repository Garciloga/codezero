# Orbit X F3 — local Windows QA-only APK build. Never publishes or signs a release.
# From a working checkout: powershell -NoProfile -File .\scripts\build-orbit-android.ps1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$androidDir = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\mobile\android'))
$expectedWrapperHash = '81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f'
$qaPackage = 'com.garciloga.android.review'
$qaVersion = '1.3.0-review-orbit-f3'

function Fail-Build([string]$reason) { throw "BLOCKED: $reason" }

$sdk = $env:ANDROID_HOME
if ([string]::IsNullOrWhiteSpace($sdk)) { $sdk = $env:ANDROID_SDK_ROOT }
if ([string]::IsNullOrWhiteSpace($sdk)) { Fail-Build 'Set ANDROID_HOME or ANDROID_SDK_ROOT to your Android SDK directory.' }
$platform = Join-Path $sdk 'platforms\android-36'
$aapt = Join-Path $sdk 'build-tools\36.0.0\aapt.exe'
if (-not (Test-Path -LiteralPath $platform -PathType Container)) {
    Fail-Build 'Android SDK platform 36 is missing.'
}
if (-not (Test-Path -LiteralPath $aapt -PathType Leaf)) {
    Fail-Build 'Android SDK build-tools 36.0.0 (aapt.exe) is missing.'
}

$jar = Join-Path $androidDir 'gradle\wrapper\gradle-wrapper.jar'
$gradleCmd = $null
$gradleArgs = @()
if (Test-Path -LiteralPath $jar -PathType Leaf) {
    $hash = (Get-FileHash -LiteralPath $jar -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $expectedWrapperHash) { Fail-Build 'Gradle Wrapper JAR SHA-256 does not match pinned Gradle 8.13.' }
    $java = Get-Command java.exe -ErrorAction SilentlyContinue
    if ($null -eq $java) { Fail-Build 'Java is required for the verified Gradle Wrapper.' }
    $gradleCmd = $java.Source
    $gradleArgs = @('-Dorg.gradle.appname=gradlew', '-classpath', $jar, 'org.gradle.wrapper.GradleWrapperMain')
} else {
    $systemGradle = Get-Command gradle.bat -ErrorAction SilentlyContinue
    if ($null -eq $systemGradle) { $systemGradle = Get-Command gradle -ErrorAction SilentlyContinue }
    if ($null -eq $systemGradle) { Fail-Build 'Verified Gradle Wrapper JAR or locally installed Gradle 8.13 is required.' }
    $gradleCmd = $systemGradle.Source
    $version = & $gradleCmd --version 2>&1
    if ($LASTEXITCODE -ne 0 -or (-not (($version -join [Environment]::NewLine) -match '(?m)^Gradle 8\.13$'))) {
        Fail-Build 'Installed Gradle must be exactly 8.13.'
    }
}

Push-Location -LiteralPath $androidDir
try {
    $buildArgs = @('--no-daemon', '--stacktrace', '-PgarcilogaReview=true', ':app:testDebugUnitTest', ':app:assembleDebug')
    & $gradleCmd @gradleArgs @buildArgs
    if ($LASTEXITCODE -ne 0) { Fail-Build "Gradle QA debug tests/build failed (exit $LASTEXITCODE)." }

    $apk = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
    if (-not (Test-Path -LiteralPath $apk -PathType Leaf) -or (Get-Item -LiteralPath $apk).Length -eq 0) {
        Fail-Build 'QA debug APK is missing or empty.'
    }
    # Windows PowerShell 5.1 defines ZipFile in the FileSystem assembly.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = $null
    try {
        $archive = [System.IO.Compression.ZipFile]::OpenRead($apk)
        if (-not $archive.GetEntry('AndroidManifest.xml')) { Fail-Build 'APK archive has no AndroidManifest.xml.' }
        if (-not $archive.GetEntry('classes.dex')) { Fail-Build 'APK archive has no classes.dex.' }
    } catch {
        Fail-Build "Generated APK archive is invalid: $($_.Exception.Message)"
    } finally {
        if ($null -ne $archive) { $archive.Dispose() }
    }

    $badging = & $aapt dump badging $apk 2>&1
    if ($LASTEXITCODE -ne 0) { Fail-Build 'aapt could not read APK package details.' }
    $badgingText = $badging -join [Environment]::NewLine
    $pkgLine = ($badging | Where-Object { $_ -match '^package: ' } | Select-Object -First 1)
    if ([string]::IsNullOrEmpty($pkgLine) -or
        $pkgLine -notmatch ("name='" + [regex]::Escape($qaPackage) + "'") -or
        $pkgLine -notmatch "versionCode='11'" -or
        $pkgLine -notmatch ("versionName='" + [regex]::Escape($qaVersion) + "'")) {
        Fail-Build 'Package ID or version differs from the isolated Orbit X QA variant.'
    }
    if ($badgingText -notmatch '(?m)^application-debuggable\s*$') {
        Fail-Build 'APK is not debuggable; refusing a release artifact.'
    }
    $apkSha256 = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Output "PASS: $apk"
    Write-Output "APK SHA-256: $apkSha256"
    Write-Output "QA package: $qaPackage — $qaVersion. No release signing, upload or deployment performed."
} finally { Pop-Location }
