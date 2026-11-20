# Validación del Bloque 2 contra el esquema real (2026-11-20)

Sin rama de Supabase (requiere que el owner confirme el costo). En su lugar: `tests/sql/full/replay.sh` aplica **las 420 migraciones** del repositorio, en orden, en un Postgres 16 desechable con piezas mínimas de la plataforma Supabase (`auth`, `storage`, `cron`, `net`, `vault`; `tests/sql/full/supabase-platform-stubs.sql`). Nada remoto. Luego `tests/sql/full/bloque2-real-schema.test.sql` prueba el bloque con usuarios, empresas, contratos, licencias, asientos y RLS reales.

Reproducir: `KEEP_DB=1 tests/sql/full/replay.sh && psql -h /var/tmp/pgfull -p 55433 -U postgres -d postgres -f tests/sql/full/bloque2-real-schema.test.sql`

## Resultado
- 420/420 migraciones aplicadas.
- 16/16 comprobaciones funcionales PASS: cuota 360° (mínimo 12, capacidad, sin apertura directa), lectura del admin bajo RLS, aislamiento entre empresas, learner sin acceso a créditos, evaluador externo anónimo (envío y sin lectura de respuestas), resumen oculto con ciclo abierto, Screening por operador con licencia, aislamiento y purga al retirar consentimiento, historial solo para la persona o su líder.

## Bug del bloque encontrado y corregido
- Las políticas RLS de `perf_360_cycle_credits`, `perf_360_cycle_roster` y `perf_external_invitations` (#742) llamaban a `codezero_private.perf_is_org_admin`, que `authenticated` no puede ejecutar a propósito: la lectura del admin fallaba con *permission denied*. Corregido en `20261119210000_perf_admin_policies_without_private_helper.sql` sin ampliar permisos.

## Defectos anteriores al bloque (no corregidos; afectan a cualquier entorno nuevo, incluida una rama de Supabase)
1. ~~`20261101110000_platform_presence_time.sql:139` cerraba un bloque con `$);`~~ **Corregido en el archivo** (producción no tiene registrada esa versión, así que no altera ningún historial aplicado).
2. Orden: `20261104093000_talent_ondemand_verified_consent.sql` usa `talent_network_candidates`, creada en `20261105120000`; también se pospusieron por cadena `20261104101000`, `20261104103000`, `20261104110000`, `20261104112000`, `20261106221000`, `20261106235000`, `20261106235100`, `20261110010000`, `20261110181000`, `20261110184000` (y por dependencia `20261119190000`). El replay las reintenta al final.
3. Migraciones de datos atadas a producción: `20261008081159` exige exactamente un owner de plataforma y `20261108130000` convierte la organización Free con UUID fijo `028b4041-…`. Una base sin datos falla; el replay siembra datos ficticios (`tests/sql/full/pre/`).

## Registro de migraciones de producción (lectura autorizada, 2026-11-20)
- El historial de producción **no usa las versiones ni nombres de los archivos del repo**: las migraciones se registraron con otras marcas de tiempo (p. ej. `owner_and_seat_billing` = `20261008083241` en producción vs `20261008081159` en el repo; `talent_ondemand_verified_consent` = `20261104112258` vs `20261104093000`).
- Archivos del repo sin registro reconocible en producción: `platform_presence_time`, `talent_foundation`, `talent_network`, `prisma_v2_attempts`, `prisma_v2_team_shares`, `nara_own_brain_memory` (pueden estar aplicados con otro nombre o pendientes; confirmarlo exige consultar el esquema de producción, no autorizado).
- Ninguna migración del Bloque 2 (#742 ni posteriores) está aplicada en producción.
- **Impacto:** una rama de Supabase creada desde producción reproduce el historial de producción, así que los defectos 2–3 no la afectan; solo afectan reconstrucciones desde los archivos (`supabase db reset`, este replay). No se renombran archivos ya aplicados para no divergir más.
- Para desplegar el Bloque 2 basta aplicar, en orden, `20261118183000` … `20261119210000`; sus dependencias (`perf_*`, `organization_memberships`, `commercial_modules`, `enterprise_live_*`, `departure_access_allowed`) figuran en el registro de producción.
