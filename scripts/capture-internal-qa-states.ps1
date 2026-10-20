#Requires -Version 5.1
# Captures four independent Playwright sessions in LOCALAPPDATA, outside Git and OneDrive.
$ErrorActionPreference='Stop'
$root=[System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $root
try {
  $remote=(& git config --get remote.origin.url)
  if ($LASTEXITCODE -ne 0 -or $remote -notmatch 'Garciloga/codezero(\.git)?$') {
    throw 'BLOCKED: open the Garciloga/codezero repository on your own Windows PC'
  }
  if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
    throw 'BLOCKED: LOCALAPPDATA is required to store private QA sessions'
  }
  $stateDir=Join-Path (Join-Path $env:LOCALAPPDATA 'Garciloga-QA-Sessions') 'codezero-po1vvatip-codezerov1.vercel.app'
  $nodeMajor=[int](& node -p "process.versions.node.split('.')[0]")
  if ($LASTEXITCODE -ne 0 -or $nodeMajor -lt 20) {throw 'BLOCKED: Node.js 20 or later is required'}
  $args=@()
  if ([string]::IsNullOrWhiteSpace($env:VERCEL_OIDC_TOKEN)) {
    if (-not (Test-Path '.env.local' -PathType Leaf)) {
      throw 'BLOCKED: .env.local missing. Refresh the private short-lived Vercel OIDC token locally.'
    }
    $args+= '--env-file=.env.local'
  }
  & node @args -e "process.exit(process.env.VERCEL_OIDC_TOKEN ? 0 : 2)"
  if ($LASTEXITCODE -ne 0) {throw 'BLOCKED: missing private short-lived VERCEL_OIDC_TOKEN'}
  if (-not (Test-Path 'sandbox-runtime/node_modules/playwright/cli.js')) {
    Write-Host 'Installing QA browser dependencies locally...'
    & npm ci --prefix sandbox-runtime --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) {throw 'BLOCKED: browser dependencies installation failed'}
  }
  & node 'sandbox-runtime/node_modules/playwright/cli.js' install chromium
  if ($LASTEXITCODE -ne 0) {throw 'BLOCKED: Chromium installation failed'}

  foreach ($role in @('owner','finance','staff','outsider')) {
    $path=Join-Path $stateDir ($role+'.json')
    if (Test-Path -LiteralPath $path -PathType Leaf) {
      Write-Host ('EXISTS: '+$role+' session. Skipping; delete it LOCALLY first if you must recapture.')
      continue
    }
    Write-Host ('CAPTURE: '+$role.ToUpperInvariant()+' in a fresh Chromium context')
    & node @args 'scripts/capture-internal-qa-state.mjs' $role
    if ($LASTEXITCODE -ne 0) {throw ('BLOCKED: '+$role+' login was not confirmed; no further roles captured')}
  }
  Write-Host ''
  Write-Host 'CAPTURE COMPLETE. Private files saved under:'
  Write-Host $stateDir
  Write-Host 'Do NOT share cookies, JSON contents, passwords or OIDC tokens.'
  Write-Host 'Next: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-internal-browser-qa.ps1'
}
finally {Pop-Location}
