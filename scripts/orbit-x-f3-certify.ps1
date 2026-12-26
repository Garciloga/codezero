# Orbit X F3 local release-preflight (Windows PowerShell 5.1 / PowerShell 7).
# Does not deploy, merge, send credentials, publish binaries or trigger Actions.
# Prerequisites: checkout on feat/orbit-x-f3-mobile-android; npm ci; JDK/Kotlin; Android SDK 36 + Gradle 8.13.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Stop-Gate([string]$reason) { throw "BLOCKED: $reason" }

$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location -LiteralPath $root
try {
    foreach ($cmd in @('git', 'node', 'npm', 'kotlinc', 'java')) {
        if ($null -eq (Get-Command $cmd -ErrorAction SilentlyContinue)) {
            Stop-Gate "$cmd is required before running this local certification."
        }
    }
    $branch = (& git branch --show-current).Trim()
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'feat/orbit-x-f3-mobile-android') {
        Stop-Gate 'Use the isolated Orbit X F3 branch; refusing to certify or build main/production.'
    }
    $sha = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { Stop-Gate 'Could not read Git commit SHA.' }
    # Fail early when native prerequisites are absent: do not spend minutes on
    # the web build only to discover that QA Android cannot be assembled.
    $sdk = $env:ANDROID_HOME
    if ([string]::IsNullOrWhiteSpace($sdk)) { $sdk = $env:ANDROID_SDK_ROOT }
    if ([string]::IsNullOrWhiteSpace($sdk)) { Stop-Gate 'Android SDK 36 is not configured (ANDROID_HOME / ANDROID_SDK_ROOT).' }
    if (-not (Test-Path -LiteralPath (Join-Path $sdk 'platforms\android-36') -PathType Container)) {
        Stop-Gate 'Android SDK platform 36 is missing.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $sdk 'build-tools\36.0.0\aapt.exe') -PathType Leaf)) {
        Stop-Gate 'Android SDK build-tools 36.0.0/aapt.exe is missing.'
    }
    if (-not (Test-Path -LiteralPath 'node_modules\typescript' -PathType Container)) {
        Stop-Gate 'Run npm ci in this checkout before certification (dependencies are not installed).'
    }

    $testFiles = @(
        'tests/orbit-x-f3-viewport.test.mjs',
        'tests/orbit-x-f3-viewport-client.test.mjs',
        'tests/orbit-x-f3-gradle-safety.test.mjs',
        'tests/orbit-x-f3-browser-runner.test.mjs',
        'tests/orbit-x-f3-android-back-js.test.mjs',
        'tests/orbit-x-f3-menu-click.test.mjs',
        'tests/orbit-x-f3-mobile-contract.test.mjs',
        'tests/orbit-x-f3-mobile-height-ci.test.mjs',
        'tests/orbit-x-f3-windows-build.test.mjs',
        'tests/orbit-x-f3-certification-entrypoint.test.mjs',
        'tests/orbit-x-f3-theme-shortcuts.test.mjs',
        'tests/orbit-x-f3-kotlin-palette.test.mjs',
        'tests/orbit-x-f3-review-config.test.mjs',
        'tests/orbit-x-f3-tabs.test.mjs',
        'tests/mobile-toolkit-contract.test.mjs',
        'tests/orbit-x-f3-kotlin-back.test.mjs',
        'tests/orbit-x-f3-kotlin-chrome.test.mjs',
        'tests/orbit-x-f3-kotlin-chrome-polling.test.mjs'
    )
    foreach ($file in $testFiles) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
            Stop-Gate "Missing F3 test file: $file"
        }
    }
    & node --test @testFiles
    if ($LASTEXITCODE -ne 0) { Stop-Gate 'F3 Node/JVM tests failed.' }

    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { Stop-Gate 'Next.js TypeScript typecheck failed.' }

    & npm run build
    if ($LASTEXITCODE -ne 0) { Stop-Gate 'Next.js production-format build failed locally.' }

    $androidBuild = Join-Path $root 'scripts\build-orbit-android.ps1'
    & $androidBuild
    if (-not $?) { Stop-Gate 'QA Android build or APK identity verification failed.' }

    Write-Output "PASS: F3 local code integration and isolated Android QA artifact checked at $sha"
    Write-Output 'Not verified by this script: WebView hardware, physical gestures, TalkBack or production release.'
    Write-Output 'No GitHub Actions, merge, release signing, upload or deployment performed.'
} finally { Pop-Location }
