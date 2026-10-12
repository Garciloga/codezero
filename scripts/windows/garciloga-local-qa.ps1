# Garciloga local-only QA helper; never links or modifies hosted Supabase.
# Requirements: Windows PowerShell, Docker Desktop Linux containers, Node 20+, Supabase CLI.
param([switch]$StartStack, [switch]$CheckApp, [switch]$Smoke)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $root
Write-Host 'Garciloga QA local - sin Supabase remoto ni pagos'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instala Node.js 20+.' }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Instala Docker Desktop.' }
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Instala Supabase CLI para Windows. No uses supabase link.' }
if ($StartStack) {
  & docker info --format '{{.ServerVersion}}' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Inicia Docker Desktop en modo Linux containers.' }
  $network = 'garciloga-local-loopback'
  & docker network inspect $network 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    & docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' $network | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la red local de Docker.' }
  }
  & supabase start --network-id $network
  if ($LASTEXITCODE -ne 0) { throw 'Supabase local no pudo iniciarse; revisa supabase start --help.' }
  Write-Host 'Usa SOLO claves locales de supabase status en .env.local; no las compartas.'
}
if ($CheckApp) {
  & node scripts/garciloga-local-qa-preflight.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Guard rechazo el entorno. NO inicies Next.js.' }
  Write-Host 'Guard OK para preparar Auth local. E2E aun sin certificar; esquema MVP pendiente.'
}
if ($Smoke) {
  # Checks the preflight again before any GET. Only fixed loopback URLs.
  # Use after npm run dev is running in another PowerShell window.
  & node scripts/garciloga-local-smoke.mjs --run
  if ($LASTEXITCODE -ne 0) { throw 'Smoke local incompleto. Revisa solo los codigos de diagnostico, nunca secretos.' }
  Write-Host 'Servicios locales respondieron. Esto NO certifica ACC/ACA/SUP ni E2E.'
}
if (-not $StartStack -and -not $CheckApp -and -not $Smoke) {
  Write-Host 'Usa -StartStack, -CheckApp o -Smoke. Nunca ejecuta migraciones o comandos cloud.'
}
