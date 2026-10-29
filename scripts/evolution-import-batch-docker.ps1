# Garciloga Evolution F4: isolated PostgreSQL 17 concurrency + idempotency.
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
# Requires Docker Desktop. No Supabase, remote DB, paid GitHub Actions or staff writes.
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$runner = Join-Path $repo "scripts\evolution-import-batch-parallel-postgres-check.mjs"
if (-not (Test-Path $runner)) { throw "Repositorio sin la prueba Evolution: $runner" }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Instala/inicia Docker Desktop para correr PostgreSQL local."
}

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker Desktop no esta iniciado." }

$container = "garciloga-import-" + [guid]::NewGuid().ToString("N").Substring(0,10)
$password = [guid]::NewGuid().ToString("N")
$database = "evolution_import_disposable_test"
$started = $false

try {
    $startArgs = @(
      "run", "-d", "--name", $container,
      "-e", "POSTGRES_PASSWORD=$password",
      "-e", "POSTGRES_DB=$database",
      "postgres:17"
    )
    & docker @startArgs | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo iniciar PostgreSQL 17." }
    $started = $true

    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        docker exec $container pg_isready -U postgres -d $database *> $null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "PostgreSQL no respondio dentro del plazo." }

    $url = "postgresql://postgres:" + $password + "@127.0.0.1:5432/" + $database
    $nodeArgs = @(
      "run", "--rm",
      "--network", "container:$container",
      "--mount", "type=bind,source=$repo,target=/work,readonly",
      "--workdir", "/work",
      "-e", "EVOLUTION_IMPORT_DISPOSABLE_DB_URL=$url",
      "node:22-bookworm",
      "bash", "-lc",
      "apt-get update -qq && apt-get install -y -qq postgresql-client >/dev/null && node --test tests/evolution-import-batch-contract.test.mjs && node scripts/evolution-import-batch-parallel-postgres-check.mjs && node --test tests/evolution-import-stage.test.mjs tests/evolution-import-stage-contract.test.mjs tests/evolution-import-stage-fixtures.test.mjs && node scripts/evolution-import-stage-disposable-check.mjs && node --test tests/evolution-import-real-canonical-contract.test.mjs tests/evolution-import-position-mapping-contract.test.mjs tests/evolution-import-handoff-contract.test.mjs tests/evolution-import-activation-preview-contract.test.mjs tests/evolution-import-activation-preview.test.mjs && node scripts/evolution-import-real-canonical-check.mjs"
    )
    Write-Host "Ejecutando pruebas en PostgreSQL 17 descartable..." -ForegroundColor Cyan
    & docker @nodeArgs
    if ($LASTEXITCODE -ne 0) { throw "FAIL: prueba de CAS, idempotencia o permisos. Revisa el log anterior." }
    Write-Host "EVOLUTION IMPORT: PRUEBAS COMPLETADAS (incluida idempotencia)" -ForegroundColor Green
}
finally {
    if ($started) {
        docker rm -f $container | Out-Null
        Write-Host "Contenedor PostgreSQL temporal eliminado." -ForegroundColor DarkGray
    }
}
