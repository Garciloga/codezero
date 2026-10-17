# Business Intelligence — Supabase QA preflight (read-only)

**Investigación del 16/10/2026.** Proyecto verificado: `garciloga-qa`, PostgreSQL 17.11. En QA existen `public.organization_memberships`, `public.organizations` y `public.profiles` y cuentan con RLS. No existen aún `public.bi_daily_metrics_v1` ni `public.organization_bi_daily_v1`. No se ejecutó DDL ni se modificaron datos.

Se verificó el tipo y nombre de columnas `organization_id`, `user_id`, `active`, `role`, `id` y `status` en QA. La política de membresías actual referencia `codezero_private.organization_access`, por lo que la prueba cruzada autenticada debe incluir la verificación de la visibilidad real de la fila de membresía para cada caso.

## Plan SQL (no ejecutado)

El archivo `schema-review.sql` es candidato a revisión y **no** equivale a una migración aprobada. Contiene sólo objetos propios del dominio BI, con seguridad por invocador y política `SELECT` por organización activa + membresía owner/admin + perfil activo. No se conceden INSERT, UPDATE o DELETE a usuarios autenticados. El productor de datos aún debe definirse y mantenerse fuera del cliente web; no debe usar el permiso de lectura para escribir datos.

La vista `security_invoker` preserva las reglas RLS, pero **esto no sustituye** ensayos de lectura directa al modelo BI y vista. Las operaciones se mantienen fuera de producción.

## Matriz de verificación pendiente de autorización para QA

| Sesión | Organización A | Organización B | Esperado |
|---|---|---|---|
| Sin sesión (anon) | cualquiera | cualquiera | no access |
| Owner activo A | A | B | A permitida, B denegada |
| Admin activo A | A | B | A permitida, B denegada |
| Learner activo A | A | B | ambas denegadas |
| Manager activo A | A | B | ambas denegadas |
| Owner desactivado A | A | B | ambas denegadas |
| Owner A / organización desactivada | A | B | ambas denegadas |
| Owner B | A | B | A denegada, B permitida |

Las pruebas deben ejecutarse con tokens reales autorizados, no con un usuario `postgres` que omite RLS. Repetir para SELECT directo en tabla, SELECT de la vista y API de exportación.

## Calidad / rendimiento

- En el rango máximo (180 días + los 180 previos), la lectura consulta por `organization_id` y `day`, con orden estable `day,segment,metric`.
- La PK `(organization_id,day,segment,metric)` cubre el filtro por organización y rango de días, y el orden de paginación.
- Ejecutar `EXPLAIN (ANALYZE, BUFFERS)` en QA con volumen representativo sin exponer PII en los logs. Medir memoria del reporte y latencia de descarga CSV/XLSX.
- Verificar la conciliación de valores monetarios exclusivamente con el contrato de Billing, sin recalcular su lógica.
- Los agregados deben ser completos, mutuamente exclusivos y revisados por el dueño de cada fuente; la ausencia de un segmento nunca debe interpretarse como total cero.
- El endpoint debe permanecer en modo `simulated` hasta que el contrato esté probado, se aprueben las vistas y se autorice la función de habilitación. No habilitar `GARCILOGA_BI_APPROVED_VIEW` mientras falte cualquier control.

Referencias: Supabase Row Level Security (`https://supabase.com/docs/guides/database/postgres/row-level-security`), Views (`https://supabase.com/docs/guides/database/views`).

## Hallazgo de seguridad — acceso directo por Data API

Las rutas de la aplicación no son el único punto de entrada: una persona autenticada con permisos de lectura sobre una tabla pública de PostgREST podría consultar un segmento pequeño directamente aunque el frontend lo oculte. Por ello se ha corregido el candidato SQL v1 para **aceptar solamente `segment='overall'`**, tanto en la tabla como en la vista pública. Los detalles de cohortes no deben colocarse en este modelo hasta diseñar permisos de base de datos más granulares y probar el acceso directo. El bloqueo de detalle en la app añade defensa en profundidad, **no reemplaza** esta restricción SQL. La variante detallada sigue pendiente y no se declara al 100%.

## Comprobación adicional de disponibilidad (16 octubre 2026)

Consulta read-only en QA: `to_regclass('public.bi_daily_metrics_v1')` y `to_regclass('public.organization_bi_daily_v1')` devolvieron ambos `null`, con PostgreSQL 17.11. La vista y el modelo de lectura aún no existen; por tanto no hay validación RLS de BI real ni habilitación del modo live. No se alteró ninguna estructura ni dato. Se mantiene la propuesta SQL bajo revisión.

## Regresión de exportación por contrato (16 octubre 2026)

Antes de certificar el endpoint en QA, verificar que el detalle CSV/XLSX incluya `Unidad` y `MXN_cents`, que todos los formatos rechacen contextos cruzados de tenant, fuente, fechas y segmento, y que ninguna respuesta `503` devuelva parte del archivo. Los tests de Node añadidos a la rama aún deben ejecutarse en checkout completo. Los escenarios aislados de HTTP con sustitutos de las APIs web aprobaron 9/9, pero no son pruebas de red ni de la aplicación Next.
