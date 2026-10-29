[CmdletBinding()]
param([switch]$Build)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

Push-Location $root
try {
    $homePath = 'app/inicio/orbit-home.tsx'
    $homeText = Get-Content -LiteralPath $homePath -Raw -Encoding UTF8
    if (-not $homeText.Contains('data-action-hub="personal"')) {
        throw 'Este checkout no contiene el Action Hub Orbit X 3.0 del PR #301.'
    }
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) {
        throw 'Falta Node.js. Instala Node.js compatible con Next.js 16.'
    }
    if (-not (Test-Path 'node_modules')) {
        Write-Host '[Preparación] Instalando dependencias con npm ci' -ForegroundColor Cyan
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci falló.' }
    }
    Write-Host '[1/3] Pruebas de Inicio, Orbit X y permisos' -ForegroundColor Cyan
    & node.exe --test 'tests/orbit-x-3-action-hub.test.mjs' 'tests/orbit-x-desktop-visible.test.mjs' 'tests/home-dashboard.test.mjs'
    if ($LASTEXITCODE -ne 0) { throw 'Las pruebas de interfaz o contrato fallaron.' }

    Write-Host '[2/3] Verificando tipos TypeScript' -ForegroundColor Cyan
    & npm.cmd run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript reportó errores. No fusionar ni desplegar.' }

    if ($Build) {
        Write-Host '[3/3] Compilando Next.js (requiere configuración de entorno)' -ForegroundColor Cyan
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Next.js build falló. No desplegar.' }
    } else {
        Write-Host '[3/3] Build omitido. Usa -Build para ejecutarlo si cuentas con el entorno configurado.' -ForegroundColor Yellow
    }
    Write-Host 'Gates locales superados. Pendiente revisar visualmente PC, Android y permisos por rol.' -ForegroundColor Green
} finally {
    Pop-Location
}
