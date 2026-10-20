#Requires -Version 5.1
param([switch]$ExpandedA11y)
# Garciloga F6: execute authenticated, READ-ONLY Chromium QA on this Windows PC.
# Neither the OIDC token nor Playwright storageState files leave this computer.
$ErrorActionPreference = 'Stop'
$originHost = 'codezero-po1vvatip-codezerov1.vercel.app'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $root
try {
    $gitRemote = (& git config --get remote.origin.url)
    if ($LASTEXITCODE -ne 0 -or $gitRemote -notmatch 'Garciloga/codezero(\.git)?$') {
        throw 'BLOCKED: run only inside the Garciloga/codezero repository'
    }
    $gitSha = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: unable to read git commit' }
    Write-Host "QA runner checkout: $gitSha"
    Write-Host 'Preview SHA (server-verified): cdf2b5c7310453e26dbb657e7a4657a3237b8880'
    Write-Host 'Target: Vercel Preview, GET/HEAD only, no production mutations'
    $env:GARCILOGA_INTERNAL_QA_URL = 'https://' + $originHost + '/'
    $env:GARCILOGA_INTERNAL_QA_HOST = $originHost

    $repoPrefix = $root.TrimEnd('\','/') + [System.IO.Path]::DirectorySeparatorChar
    foreach ($role in @('OWNER','FINANCE','STAFF','OUTSIDER')) {
        $name = 'GARCILOGA_INTERNAL_' + $role + '_STATE'
        $path = [Environment]::GetEnvironmentVariable($name,'Process')
        if ([string]::IsNullOrWhiteSpace($path)) {
            if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
                $detected = Join-Path $env:LOCALAPPDATA ('Garciloga-QA-Sessions\codezero-po1vvatip-codezerov1.vercel.app\' + $role.ToLowerInvariant() + '.json')
                if (Test-Path -LiteralPath $detected -PathType Leaf) {
                    $path = $detected
                    Write-Host "$role private QA session found in LOCALAPPDATA"
                }
            }
            if ([string]::IsNullOrWhiteSpace($path)) {
                $path = Read-Host "Absolute path to $role Playwright storageState JSON (never paste its contents)"
            }
        }
        if (-not [System.IO.Path]::IsPathRooted($path)) {
            throw "BLOCKED: $role needs an absolute path"
        }
        $absolute = [System.IO.Path]::GetFullPath($path)
        if ($absolute.StartsWith($repoPrefix,[StringComparison]::OrdinalIgnoreCase) -or
            $absolute.Equals($root,[StringComparison]::OrdinalIgnoreCase)) {
            throw "BLOCKED: $role session must be stored OUTSIDE the Git repository"
        }
        if (-not (Test-Path -LiteralPath $absolute -PathType Leaf)) {
            throw "BLOCKED: $role session JSON is not available at the entered path"
        }
        $expected = [System.IO.Path]::GetFullPath(
            (Join-Path (Join-Path (Join-Path $env:LOCALAPPDATA 'Garciloga-QA-Sessions') $originHost) ($role.ToLowerInvariant() + '.json'))
        )
        if (-not $absolute.Equals($expected,[StringComparison]::OrdinalIgnoreCase)) {
            throw "BLOCKED: $role state file must belong to this exact verified Preview; recapture instead of using old sessions"
        }
        [Environment]::SetEnvironmentVariable($name,$absolute,'Process')
    }

    Write-Host 'Verifying all four sessions belong to garciloga-qa (never displaying cookies)...'
    & node 'scripts/verify-internal-qa-session-target.mjs'
    if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: session target mismatch; login again against the new Preview before E2E' }

    $nodeMajor = [int](& node -p "process.versions.node.split('.')[0]")
    if ($LASTEXITCODE -ne 0 -or $nodeMajor -lt 20) {
        throw 'BLOCKED: install Node.js 20+ before running Chromium QA'
    }

    $nodeArgs = @()
    if ([string]::IsNullOrWhiteSpace($env:VERCEL_OIDC_TOKEN)) {
        if (-not (Test-Path -LiteralPath '.env.local' -PathType Leaf)) {
            throw 'BLOCKED: OIDC token not in process environment and .env.local is missing'
        }
        $nodeArgs += '--env-file=.env.local'
    }
    & node @nodeArgs -e "process.exit(process.env.VERCEL_OIDC_TOKEN ? 0 : 2)"
    if ($LASTEXITCODE -ne 0) {
        throw 'BLOCKED: VERCEL_OIDC_TOKEN is absent or expired; refresh it with the authenticated Vercel CLI'
    }

    if (-not (Test-Path -LiteralPath 'sandbox-runtime/node_modules/playwright/cli.js')) {
        Write-Host 'Installing QA-only browser dependencies...'
        & npm ci --prefix sandbox-runtime --ignore-scripts --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: npm ci for browser QA failed' }
    }
    & node 'sandbox-runtime/node_modules/playwright/cli.js' install chromium
    if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: Chromium setup failed' }

    Write-Host 'Running browser contract preflight...'
    & node --test 'tests/internal-browser-contract.test.mjs'
    if ($LASTEXITCODE -ne 0) { throw 'BLOCKED: browser contract preflight failed' }

    Write-Host 'Running real authenticated, READ-ONLY E2E checks...'
    & node @nodeArgs 'scripts/internal-browser-qa.mjs'
    $status = $LASTEXITCODE
    if ($status -ne 0) {
        Write-Host "E2E runner exited with code $status (review FAIL/BLOCKED output)"
        Write-Host 'Running READ-ONLY route diagnostics to distinguish auth, server errors and navigation timing...'
        & node @nodeArgs 'scripts/diagnose-internal-qa-navigation.mjs'
        if ($LASTEXITCODE -ne 0) { Write-Host 'Diagnostic had navigation errors; do not mark any E2E as passed.' }
    }
    if ($status -eq 0 -and $ExpandedA11y) {
        Write-Host 'Executing expanded READ-ONLY WCAG and mobile QA (opt-in)...'
        & node @nodeArgs 'scripts/internal-expanded-a11y-qa.mjs'
        $status = $LASTEXITCODE
        if ($status -ne 0) {
            Write-Host 'Expanded WCAG QA has FAIL/BLOCKED results; base role E2E results remain valid.'
        }
    }
    exit $status
}
finally {
    Pop-Location
}
