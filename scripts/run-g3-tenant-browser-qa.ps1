#Requires -Version 5.1
# G3 read-only enterprise tenant QA (X-01/X-02 partial); local sessions never leave this PC.
$ErrorActionPreference='Stop'
$root=[System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $root
try {
  $remote=(& git config --get remote.origin.url)
  if($LASTEXITCODE -ne 0 -or $remote -notmatch 'Garciloga/codezero(\.git)?$'){
    throw 'BLOCKED: this command must run inside Garciloga/codezero'
  }
  $sha=(& git rev-parse HEAD).Trim()
  Write-Host ('G3 runner checkout: '+$sha)
  Write-Host 'Application Preview SHA: cdf2b5c7310453e26dbb657e7a4657a3237b8880'
  Write-Host 'QA ONLY: no POST, DELETE, PATCH, PUT, uploads or data writes.'
  $hostName='codezero-po1vvatip-codezerov1.vercel.app'
  $sessions=Join-Path $env:LOCALAPPDATA ('Garciloga-QA-Sessions\'+$hostName)
  if([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA) -or -not (Test-Path -LiteralPath $sessions -PathType Container)){
    throw 'BLOCKED: local sessions missing. Run the existing F6 session-capture launcher first.'
  }
  $nodeMajor=[int](& node -p "process.versions.node.split('.')[0]")
  if($LASTEXITCODE -ne 0 -or $nodeMajor -lt 20){throw 'BLOCKED: Node.js 20+ is required'}
  $args=@()
  if([string]::IsNullOrWhiteSpace($env:VERCEL_OIDC_TOKEN)){
    if(-not (Test-Path -LiteralPath '.env.local' -PathType Leaf)){
      throw 'BLOCKED: temporary VERCEL_OIDC_TOKEN is missing (environment or .env.local)'
    }
    $args+='--env-file=.env.local'
  }
  & node @args -e "process.exit(process.env.VERCEL_OIDC_TOKEN ? 0 : 2)"
  if($LASTEXITCODE -ne 0){throw 'BLOCKED: refresh your temporary OIDC token using your authenticated Vercel CLI'}
  if(-not (Test-Path -LiteralPath 'sandbox-runtime/node_modules/playwright/cli.js')){
    & npm ci --prefix sandbox-runtime --ignore-scripts --no-audit --no-fund
    if($LASTEXITCODE -ne 0){throw 'BLOCKED: Playwright installation failed'}
  }
  & node 'sandbox-runtime/node_modules/playwright/cli.js' install chromium
  if($LASTEXITCODE -ne 0){throw 'BLOCKED: Chromium installation failed'}
  foreach($existing in @('finance','staff','outsider')){
    if(-not (Test-Path -LiteralPath (Join-Path $sessions ($existing+'.json')) -PathType Leaf)){
      throw ('BLOCKED: previously certified F6 session missing: '+$existing)
    }
  }
  foreach($actor in @('a-owner','a-learner')){
    if(-not (Test-Path -LiteralPath (Join-Path $sessions ($actor+'.json')) -PathType Leaf)){
      Write-Host ('Capture missing Empresa A session '+$actor+' in private Chromium...')
      & node @args 'scripts/g3-capture-tenant-state.mjs' $actor
      if($LASTEXITCODE -ne 0){throw ('BLOCKED: Empresa A session capture failed: '+$actor)}
    } else {
      Write-Host ('EXISTS: '+$actor+' session; will verify origin and scope before testing')
    }
  }
  & node --test 'tests/g3-enterprise-tenant-contract.test.mjs'
  if($LASTEXITCODE -ne 0){throw 'BLOCKED: G3 browser contract tests failed'}
  Write-Host 'Running G3 X-01/X-02 partial authenticated browser read-only checks...'
  & node @args 'scripts/g3-enterprise-tenant-browser-qa.mjs'
  $status=$LASTEXITCODE
  Write-Host ('G3 browser exit code: '+$status)
  Write-Host 'These are partial X-01/X-02 checks, NOT 35 complete enterprise E2E scenarios.'
  exit $status
} finally {Pop-Location}
