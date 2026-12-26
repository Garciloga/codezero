# Business Expansion · pendientes

Entró a la Fábrica el 25 de diciembre de 2026 por orden del propietario. Viene de los PR #420 y #396, que salieron de la Zona de abordaje.

## Lo que ya está integrado (no volver a traer del PR #420)

El código de los 12 módulos entró a `main` el 4 de noviembre de 2026 con el PR #549 (commit `be38a281`) y desde entonces se ha mejorado ahí. La copia del PR #420 es anterior: fusionarla revertiría esos cambios.

- **Operaciones:** Handoff, Operations, Knowledge, Team Pulse, Onboarding, Coverage → `app/business/operations/`, `lib/business-operations/`.
- **Inteligencia:** Quality, Customer Health, Talent Match, Process Intelligence, Voice, Business Services → `app/business/intelligence/`, `lib/business-intelligence/`.
- **Producción, consulta del 25 dic 2026:** existen las 18 tablas `business_ops_*` y las 6 `business_bi_*`; 1 empresa tiene habilitados ambos grupos en `business_module_entitlements`.
- **Notificaciones:** la bandeja global ya lee `business_ops_notifications`.

La base para seguir es siempre `main`, no la rama `integration/zona-all-modules-20261102-qa`.

## Lo que falta

| # | Pendiente | Estado comprobado en `main` |
|---|---|---|
| 1 | Recorridos E2E con sesión real: líder, colaborador y dos empresas | Sin evidencia. Las pruebas y su configuración no estaban en `main`; se rescataron aquí |
| 2 | Alertas de plazos automáticas | `business_ops_scan_alerts` solo corre con el botón del líder; no hay cron |
| 3 | Unir el onboarding 30/60/90 con el de People Development | Listado como pendiente en `INTEGRATION.md`; confirmar antes de empezar |
| 4 | Conectar Knowledge con Nara | El adaptador `business-ops-knowledge/1` solo lo usa su propia ruta; Nara no lo consume |
| 5 | Portugués y francés | `lib/business-operations/i18n.ts` cae a inglés. PT y FR están ocultos en el producto |
| 6 | Eventos de Operaciones hacia Inteligencia | Sin transporte según `INTEGRATION.md` |
| 7 | Precio y cobro | Cotizador provisional en `lib/business-intelligence/pricing.ts`. No activar Stripe sin orden del propietario |
| 8 | Funciones avanzadas de Inteligencia | Primera versión manual, sin automatización ni predicción |

## Archivos rescatados

- `tests/e2e/business-operations.spec.mjs`
- `tests/e2e/business-intelligence.spec.mjs`
- `playwright.business-ops.config.mjs`

Son de noviembre: revisar sus selectores contra las pantallas actuales, que cambiaron de componentes en los PR #829 y #870. No se han ejecutado en esta rama.

## Salida de la Fábrica

Cada pendiente sale en su propio PR pequeño desde `main`, con pruebas. No fusionar el PR #423 ni el #420.
