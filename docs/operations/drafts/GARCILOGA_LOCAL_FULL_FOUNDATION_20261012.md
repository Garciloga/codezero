# Garciloga · Conversión estructural LOCAL de 15 requisitos · 12/oct/2026

**Alcance estrictamente local y experimental.** Este procedimiento prepara 14 tablas requeridas por el contrato de diagnóstico y un trigger en la base Supabase local de Docker Desktop. No restituye todos los módulos avanzados existentes en producción ni garantiza paridad de datos, permisos finales, funcionalidades o aprobaciones comerciales. No aplica migraciones productivas ni mueve datos de usuarios.

## Código y validación

- Cinco archivos SQL versionados en `supabase/local_qa_drafts/`, **no** en `supabase/migrations/`: cuentas, academia, límites de solicitudes, soporte, organizaciones.
- Runner `scripts/garciloga-local-full-foundation.mjs`. Operaciones exclusivas `--check-local-only` (solo comprobación) y `--apply-local-foundation` (modifica solo contenedor Docker de Postgres local).
- Pruebas `tests/garciloga-local-full-foundation.test.mjs` y `scripts/qa-full-foundation-postgres-ci.sh` usando contenedor PostgreSQL 17 descartable, `--network none`, sin puertos publicados, sin personas, sin tokens y sin proveedores de pago.
- Una **sola transacción SQL** para las cinco etapas: todas las tablas, RLS y permisos deben pasar postflight antes de COMMIT. Un error aborta la conversión y no se deben hacer reparaciones manuales a ciegas.
- Privilegios: usuarios autenticados no pueden actualizar rol/plan/campos Stripe, escribir intentos y notas directamente ni crear asociaciones empresariales; acceso a perfiles propios y lectura académica inicial limitada al Nivel 1. Las escrituras requieren rutas de servidor verificadas aparte.
- No se importan contenidos académicos comerciales completos, FAQs reales ni clientes, contratos, pagos o usuarios de producción.

## Instrucciones de comprobación para la persona propietaria

Mantén Docker Desktop y el Supabase local que ya estaban funcionando. Abre **PowerShell normal** desde tu escritorio:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
node --test tests/garciloga-local-full-foundation.test.mjs
node scripts/garciloga-local-full-foundation.mjs --check-local-only
```

Solo con todos los tests aprobados y con `code: LOCAL_FULL_FOUNDATION_PREFLIGHT_PASSED` es posible aplicar el esquema en el **Docker local**:

```powershell
node scripts/garciloga-local-full-foundation.mjs --apply-local-foundation
```

**Esta segunda orden SÍ realiza cambios en la base PostgreSQL local.** No ejecutarla si el ordenador contiene cuentas reales o si el guard la bloquea. No necesita contraseñas ni archivos de producción. Los controles comprueban: rama y checkout, ausencia de URLs/secretos remotos en el entorno, contenedor `supabase_db_codezero-workspace-sandbox`, puertos publicados exclusivamente en localhost, **cero usuarios y cero tablas objetivo existentes**, configuración de migraciones automáticas deshabilitadas y origen versionado intacto.

Resultado de éxito: `code: LOCAL_FULL_FOUNDATION_APPLIED`, `scoped_objects_total: 15`, `e2e_certified: false`, `production_approved: false`. En cualquier error, detenerse y compartir solo el código de diagnóstico, sin logs crudos o claves.

## Verificación real después de la aplicación

Generar consulta de solo lectura:

```powershell
node scripts/garciloga-local-db-summary.mjs | Set-Clipboard
```

Pegar **solo en Studio CLI LOCAL** (`http://127.0.0.1:54323`) y revisar la tabla agregada. La suma total debe continuar en **15** y cada gate debería cambiar de `MISSING_TABLE`/`MISSING_TRIGGER` a `PRESENT_NEEDS_E2E`. Si aparece un estado de error, no iniciar aplicaciones ni usuarios.

Para verificar ausencia de actualización directa de cinco columnas privilegiadas:

```powershell
node scripts/garciloga-local-effective-privileges.mjs | Set-Clipboard
```

También ejecutar esta consulta **solo local**. Esperar `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` para cada columna de `public.profiles`. No autoriza el cambio del plan, el rol o cuotas por el usuario.

## Puertas E2E que continúan abiertas

- Registro, confirmación por correo en Inbucket, login, restablecimiento, protección de sesión y alta de perfil completo aún exigen aplicación web local y usuarios ficticios.
- Academia: contenido, ejercicios, intentos, bloqueo de evaluaciones, revisiones humanas y scoring no quedan validados por una estructura SQL.
- Empresas: invitaciones, acceso cruzado, roles, planes y aislamiento multicliente todavía exigen rutas de backend y ensayos con varios actores.
- Soporte: tickets, mensajes, backend de escritura y permisos entre usuarios necesitan E2E específico.
- Vector seguirá como incidencia técnica hasta identificar y corregir el motivo de reinicios.
- Por lo tanto: **0/8 piloto E2E y 0/17 comercial E2E certificados**. Infraestructura Fase A aprobada; esta conversión únicamente habilita futuras pruebas, no salida a producción.

**Prohibido:** `supabase link`, `db push`, `db reset`, restauraciones de copias reales, Docker prune, Stripe Live, alteraciones de cuentas alojadas, cambios en Vercel o despliegues.
