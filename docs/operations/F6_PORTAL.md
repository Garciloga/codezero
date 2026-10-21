# F6 · Portal web y experiencia

Estado: **integrado en la rama de entrega y desplegable**. Las escrituras del centro interno siguen apagadas hasta aplicar su SQL. Pruebas E2E/QA al final (propietario).

## Origen

- PR #141 · Portal público: `draft/portal-discovery-responsive-20261019` (`7d830e6`).
- PR #142 · Experiencia y operaciones internas: `draft/f6-experience-operations-20261019` (`c388a9c`; incluye los commits SQL/QA del 20/oct).
- Los dos parten de `deploy/garciloga-visual-preview-20261016` (30 commits sobre `main`), que entra con ellos.

Conflictos resueltos:
- `app/(public)/page.tsx`: se conservan las dos secciones nuevas, la descarga de la app (F5/Android) y "Explora Garciloga por dentro" (#141).
- `scripts/localization-audit-exceptions.json`: unión de las entradas de ambas ramas.

## Qué queda activo al desplegar

- Portal público rediseñado: explorador de programas con búsqueda (ES/EN/PT/FR) y vistas responsivas.
- Demos estáticas `public/recorrido/` y `public/experience-center/`. Todo es ficticio y está marcado así: los precios son ilustrativos y no hay enlaces a checkout, Stripe ni APIs (verificado).
- Centro interno (`/internal`, `/internal/team`): solo con `GARCILOGA_INTERNAL_CENTER_ENABLED=1`. Ofrece el catálogo de módulos filtrado por permisos del servidor, personal paginado, validación de identidad exacta y bloqueo de formularios si alguna lectura falla.
- `/internal/enterprise-lab` es una maqueta con datos ficticios: solo con `CODEZERO_ENTERPRISE_PREVIEW=1` y OWNER. No activarla en producción.

## SQL para las escrituras del centro interno

`app/api/internal/staff/route.ts` (ya en `main`) llama a `platform_complete_staff_invitation` y `platform_apply_staff_change`. En QA se instalaron a mano con un borrador que además verifica cuentas de prueba concretas. Ahora quedan como migración:

`supabase/migrations/20261021110000_internal_staff_atomic.sql`: las dos funciones con auditoría transaccional, `EXECUTE` solo para `service_role` y sin el preflight de QA. Es idempotente.

Requisitos previos, que hoy son **borradores** (no migraciones) y ya están aplicados en `garciloga-qa`:
1. `supabase/migrations/026_add_admin_audit_log.sql`
2. `supabase/drafts/2026-10/20261011121000_internal_rbac_finance_mx_draft.sql` (`platform_staff`, `platform_permission_overrides`; también crea objetos de finanzas internas, así que conviene revisarlo antes de producción)
3. `supabase/drafts/2026-10/20261011130000_internal_staff_multirole_draft.sql` (`platform_staff_role_grants`)
4. `20261021110000_internal_staff_atomic.sql`

Verificado con PostgreSQL embebido: la cadena 1→4 aplica limpia, se puede repetir sin error y `authenticated` no puede ejecutar las funciones.

Los scripts de `supabase/drafts/qa/` (pruebas con rollback y la verificación de RLS entre empresas) son herramientas de QA: **no** se aplican en producción.

## Validación ya ejecutada en la rama de entrega

`npm test` 1006/1006, typecheck y Next build PASS (147 páginas).

Evidencia previa que **no** se traslada a esta SHA: 18/18 E2E de lectura, 40/40 axe y 23/23 del portal, todo sobre otras SHA.

## Checklist de QA (para el final)

- Volver a correr en la SHA de esta rama: `run-internal-browser-qa.ps1`, `-ExpandedA11y` y el portal en Chromium/Firefox/WebKit.
- Altas, cambios y revocaciones por HTTP con un buzón de captura controlado, limpieza verificable y auditoría.
- Aislamiento multiempresa en el navegador.
- Android físico.
