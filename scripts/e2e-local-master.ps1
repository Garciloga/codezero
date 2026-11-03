# Garciloga E2E local — Windows PowerShell 5.1+ / PowerShell 7+
# Sin GitHub Actions, despliegues ni credenciales remotas.
[CmdletBinding()]
param([switch]$Quick)

$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
if(-not (Get-Command node -ErrorAction SilentlyContinue)){
  throw 'Node.js no está disponible. Instala la versión compatible con el proyecto.'
}
if(-not (Get-Command git -ErrorAction SilentlyContinue)){
  throw 'Git no está disponible en esta sesión.'
}
Push-Location $projectRoot
try {
  $arguments=@('scripts/e2e-local-master.mjs')
  if($Quick){$arguments+='--quick'}
  & node @arguments
  $status=$LASTEXITCODE
  if($status -ne 0){
    Write-Host "QA terminó con estado $status. Revisa reports/local-e2e/." -ForegroundColor Yellow
  }
  exit $status
}
finally{Pop-Location}
