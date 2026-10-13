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
  # Enumerate first: docker network inspect on a missing network writes to stderr,
  # which Windows PowerShell 5.1 treats as terminating with ErrorActionPreference=Stop.
  $existingNetworks = @(& docker network ls --format '{{.Name}}')
  if ($LASTEXITCODE -ne 0) { throw 'No se pudieron listar las redes locales de Docker.' }
  if ($existingNetworks -notcontains $network) {
    & docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' $network | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la red local de Docker.' }
  }
  # Never silently reuse a network with the expected name but unsafe binding.
  $networkJson = & docker network inspect $network
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo verificar la red local de Docker.' }
  $networkDetails = @(($networkJson -join [Environment]::NewLine) | ConvertFrom-Json)
  if ($networkDetails.Count -ne 1 -or
      $networkDetails[0].Driver -ne 'bridge' -or
      $networkDetails[0].Options.'com.docker.network.bridge.host_binding_ipv4' -ne '127.0.0.1') {
    throw 'NETWORK_LOOPBACK_BINDING_REQUIRED: revisa la red Docker local; no se inicia Supabase.'
  }
  & supabase start --network-id $network
  if ($LASTEXITCODE -ne 0) { throw 'Supabase local no pudo iniciarse; revisa supabase start --help.' }
  # Supabase may publish explicit 0.0.0.0/[::] ports even on a loopback-bound
  # bridge. Inspect the ACTUAL container port mappings, not network options.
  & node scripts/garciloga-local-port-audit.mjs --run
  if ($LASTEXITCODE -ne 0) {
    Write-Warning 'UNSAFE_DOCKER_PORT_BINDINGS: deteniendo Supabase local; no ejecutes pruebas.'
    & supabase stop | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw 'STOP_FAILED: detén Supabase manualmente con supabase stop; no continúes.'
    }
    throw 'UNSAFE_DOCKER_PORT_BINDINGS: exige puertos publicados SOLO en 127.0.0.1 o ::1.'
  }
  Write-Host 'Port bindings solo loopback verificados. Nunca equivale a pruebas E2E.'
  Write-Host 'Usa SOLO claves locales de supabase status en .env.local; no las compartas.'
}
if ($CheckApp) {
  & node scripts/garciloga-local-port-audit.mjs --run
  if ($LASTEXITCODE -ne 0) { throw 'UNSAFE_DOCKER_PORT_BINDINGS: no inicies Next.js.' }
  & node scripts/garciloga-local-qa-preflight.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Guard rechazo el entorno. NO inicies Next.js.' }
  Write-Host 'Guard OK para preparar Auth local. E2E aun sin certificar; esquema MVP pendiente.'
}
if ($Smoke) {
  & node scripts/garciloga-local-port-audit.mjs --run
  if ($LASTEXITCODE -ne 0) { throw 'UNSAFE_DOCKER_PORT_BINDINGS: no hacer smoke.' }
  # Checks the preflight again before any GET. Only fixed loopback URLs.
  # Use after npm run dev is running in another PowerShell window.
  & node scripts/garciloga-local-smoke.mjs --run
  if ($LASTEXITCODE -ne 0) { throw 'Smoke local incompleto. Revisa solo los codigos de diagnostico, nunca secretos.' }
  Write-Host 'Servicios locales respondieron. Esto NO certifica ACC/ACA/SUP ni E2E.'
}
if (-not $StartStack -and -not $CheckApp -and -not $Smoke) {
  Write-Host 'Usa -StartStack, -CheckApp o -Smoke. Nunca ejecuta migraciones o comandos cloud.'
}
