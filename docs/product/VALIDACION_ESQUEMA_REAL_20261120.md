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

## Validación en el proyecto QA `garciloga-qa` (2026-11-20)
Ejecutada por ChatGPT siguiendo las instrucciones; verificada después por lectura directa:
- Registradas en QA las 10 migraciones del bloque (`bloque2_20261119120000` … `bloque2_20261119210000`). Las bases de #742 ya estaban como `cert_qa_20261120_01/02`.
- 8/8 funciones clave contienen la lógica del bloque (licencia de operador en Screening, purga al retirar, umbral 3 en `perf_skills_gap`, resumen externo oculto con ciclo abierto, apertura 360°, historial, reconciliación, lista de invitaciones) y los 6 disparadores existen. Las 3 políticas corregidas no usan el helper privado.
- ChatGPT informa la prueba funcional como superada; no entregó la lista de `PASS`.
- **Advisors de seguridad:** solo hallazgos esperados por diseño: RPC `SECURITY DEFINER` invocables por `authenticated`/`anon` (validan permisos dentro; las anónimas son las de token para evaluador externo y candidato) y dos tablas con RLS sin políticas (`perf_external_submissions`, `perf_360_issuance_log`), que equivale a denegar todo a clientes.
- **Advisors de rendimiento:** claves foráneas sin índice → corregido en `20261119220000_bloque2_fk_indexes.sql`, aplicado y registrado en QA como `20261120214216` (informado por ChatGPT). Quedan 5 índices de tablas que no son de esta rama: `perf_360_included_cycle_claims` (3) y `screening_evidence_files` (2).

## Trabajo paralelo detectado en QA (no está en esta rama)
`cert_qa_20261120_03…07` (redacción y retención de evidencia de Screening, catálogo de planes Garciloga, recálculo comercial, checkout Stripe de prueba) y objetos `perf_360_included_cycle_claims` / `perf_360_claim_included_cycle`, `screening_case_redact`, `screening_evidence_*`. Hay **dos mecanismos para los ciclos 360° incluidos** (mis créditos vs. *claims*); y `20261119170000` redefine `screening_candidate_consent` encima de `cert_qa_03`, que pudo cambiarla. Hay que unificarlos antes de producción.

## QA tras integrar PR #747 (2026-11-21)
Aplicadas en `garciloga-qa` (por ChatGPT): `20261119180000` (re-aplicada), `20261120130000`, `20261120140000`. Verificación por lectura directa: disparador y emisión de créditos retirados, bitácora eliminada, `screening_is_admin` sin licencia (owner/admin puro), 4 políticas restrictivas de licencia Screening y 3 disparadores de escritura, resumen externo con `cycle_open`, *claim* que cuenta el grupo real, candado que acepta *claim*, 0 créditos incluidos disponibles. Pruebas funcionales en QA tras esta actualización: NOT RUN (sí PASS en el historial local y en la certificación de #747, 72/72).
