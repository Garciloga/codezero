# Garciloga 360° · Zona #76 · checklist de corte y recuperación

**Corte:** 20/oct/2026 CDMX · **Estado:** NO-GO producción, Preview QA READY.
**Release candidato protegido:** PR #76 (`release/zona-de-abordaje-20261013`) @ `32d0dc8bf9e4dd1e32448e10d51c1855ea578a85`.
**QA-only patch independiente:** `qa/zona76-sql-security-gates-20261020` (no fusionar sin repetir pruebas sobre SHA integrada).
**Vercel QA:** [READY](https://codezero-qh0pr81be-codezerov1.vercel.app/) `dpl_8NtQvLRcduWb7ynBtsPTSVxp7n61`.
**Producción actual:** main @ `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98` (no modificada aquí).

## Evidencia lograda

- `docs/qa/zona76-release-security-gates.sql`: **13/13 PASS** en `garciloga-qa`, solo lecturas de permisos/metadatos. No prueba JWT/browser/aislamiento por fila.
- `docs/qa/zona76-production-preflight.readonly.sql`: **15 comprobaciones** en producción, **BASE 6/6**, **F5 BLOCKER 0/5** (faltan 4 columnas y bucket). No se alteraron datos.
- `docs/qa/zona76-f5-idempotence-rollback.sql`: parche para evitar duplicar `support_tickets_affected_module_size`; dos aplicaciones en fixture temporal PostgreSQL PASS, ROLLBACK, sin persistencia.
- PR #76: suite Node del sandbox 1006/1006, typecheck/build PASS documentado. Los runs de GitHub Actions CI y Security fallaron sin pasos/logs; no significa que los tests de código hayan fallado. CI #85 es **opcional**.
- Matriz auténtica empresarial **0/35** E2E integral certificado; no reutilizar PASS de suites parciales.

## Puertas antes de producción (secuenciales)

1. **Corregir integración segura del secreto QA:** `SUPABASE_SECRET_KEY` solo en el Preview de la rama release, desde Supabase `garciloga-qa`. No poner en cliente, GitHub ni Notion. Confirmar `GET /api/health` HTTP 200 **detrás de la protección Vercel** antes de pruebas.
2. **E2E de escritura en Supabase QA con sesiones reales**: OWNER, FINANCE, STAFF, OUTSIDER, 2 organizaciones, invitación/baja/revocación, cross-tenant; matriz 35, rol y JWT, rollback de datos sintéticos. Ejecutar checklists F5/F6/F8/F9 y Android físico. No contar 13 SQL como E2E.
3. **Reconciliar migraciones F8/F9** aplicadas por bloques SQL en QA con historial final de Git y su orden; validar que tablas RLS y vista `security_invoker` conservan permisos. Confirmar desactivación de todos los flags no certificados.
4. **Integrar/parchear F5**: revisar el diff exacto en rama QA, probar `npm test`, typecheck y build sobre la nueva SHA en Preview, retestar automatizaciones SQL + tickets históricos + imágenes WEBP + rechazo/descarga ajena + request idempotente.
5. **Ensayo de migración productiva sin cambio**: preflight read-only debe cumplir BASE 6/6, backup/restauración verificable, SQL revisada y orden respaldado. No hacer DDL en producción hasta nueva GO explícita.
6. **Preproducción aislada y revisión Security** para SHA final: runs completos o runner alternativo, errores y regresiones E2E, variables sin leakage, cron/correos en `dry_run`, pruebas de `/admin` y `/help/tickets/[id]` con objetos adecuados.
7. **GO explícito del propietario** para migraciones específicas y la misma SHA; definir ventana y reversión.
8. **F5 antes de publicar código nuevo**: migración idempotente F5 obligatoria para ticket_detail/admin. F6 interno, F8 email y F9 live pueden seguir apagados, pero comprobar fail-closed; aplicar F8/F9 solo cuando corresponda por alcance aprobado.
9. **Desplegar/probar/promover** únicamente build con configuración producción, sin heredar artefacto Preview QA. Verificar /, /programas, /admin, /help/tickets/[id], login, errores y logs. No activar correos, scheduler, Stripe Live o modo BI real por efecto colateral.
10. **Rollback**: retener deployment productivo anterior como candidato; si falla aplicación, revertir tráfico/domino y mantener extensiones SQL aditivas (NO eliminar columnas/datos en caliente). Resolver contaminación solo con backup probado y procedimiento de recuperación autorizado.

## Condiciones STOP

- Cualquier falla P0/P1, 401/503 de QA, permiso cross-tenant inesperado, RLS inseguro, backup no verificable, SQL productivo no probado, builds/checks de SHA incongruentes o E2E 35 incompletos => **NO-GO**.
- Nunca convertir la autorización «haz todo autónomo» en autorización para sacrificar integridad de usuarios.
- Falta de GitHub Actions de pago **no** bloquea si runner alternativo cubre puertas equivalentes.
- PR #76 permanece única Zona de abordaje; esta rama es QA/corrección independiente.

Seguimiento: [Atención de Nara #139](https://github.com/Garciloga/codezero/issues/139) · [Atención de Isaac #138](https://github.com/Garciloga/codezero/issues/138).
