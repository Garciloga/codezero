# Garciloga 360° — Bloque 1: arquitectura comercial y experiencia adaptativa

**Estado:** implementación de librerías puras + pruebas. Sin UI conectada, sin SQL, sin Stripe, sin despliegue. Precios **propuestos, no autorizados para cobro**.

## 1. Auditoría del estado actual vs. objetivo
| Área | Hoy | Objetivo | Brecha |
|---|---|---|---|
| Catálogo | `lib/commercial-catalog.ts` (free/starter/pro/enterprise + add-ons, v `commercial-2026-11-03`) | Catálogo 360° versionado | Nuevo `lib/plan-layout-catalog.ts` (v `garciloga-360-proposal-2026-11-19`), aislado y sin cobro |
| Matriz | `lib/plan-capability-matrix.ts` (comparativa, no concede) | plan × módulo × rol × seat | Matriz en compositor (abajo) |
| Navegación | `navigationForWorkspace` (rol/flags) → `organizeSuiteNavigation` (orden fijo por suite) | Orden por plan contratado | `composeLayout` reordena/filtra por plan, rol, seat y flags |
| Contrato no verificable | `verifyCompanyPlan` → `unverified` | Estado seguro, no Free | `composeLayout` → `state:'unverified'`, superficie mínima |
| Screening | PR #742: SQL en borrador, sin UI | Módulo visible en Growth/Complete | Marcado `not_available_yet`; nunca se muestra |
| Evaluación 360° | `/desempeno` | Módulo Evaluaciones | Mapeado a `evaluations` |
| i18n | Mayormente ES | ES-MX/EN/PT/FR | `lib/plan-layout-i18n.ts` para etiquetas de distribución |

## 2. Matriz de derechos (planes propuestos, solo cuando `proposedPlansActive`)
Siempre: Inicio, Ayuda, Mi plan, Ajustes.

| Módulo | Free Emp. | Core | Workforce | Growth | Complete | Rol mínimo |
|---|---|---|---|---|---|---|
| Personas | ✓ | ✓ | ✓ | ✓ | ✓ | empleado |
| Clock In / Asistencia | ✓ básico | ✓ | ✓ | ✓ | ✓ | empleado + seat |
| Time Off | ✓ básico | ✓ | ✓ | ✓ | ✓ | empleado + seat |
| Evaluaciones | — | ✓ básica | ✓ | ✓ | ✓ | empleado + seat |
| Prisma | — | ✓ intro | ✓ | ✓ | ✓ | empleado + seat |
| Academia / Carrera / Habilidades | — | — | — | ✓ | ✓ | empleado + seat |
| Analytics | — | — | — | ✓ | ✓ | manager |
| Talent | — | — | — | ✓ | ✓ | manager |
| Screening | — | — | — | (no publicado) | (no publicado) | admin |
| Config. organización/permisos/seats/billing | admin | admin | admin | admin | admin | owner/admin |

Individual: Free (Academia), Aprende (+Prisma, Habilidades, Carrera), Profesional (+Analytics personal). Invitado: solo Inicio y Ayuda. Sin seat: solo Inicio/Ayuda/Mi plan/Ajustes.

## 3. Navegación contextual
Una sola salida `Layout` alimenta sidebar, tabs móviles (≤4), accesos rápidos, widgets de Inicio, búsqueda, breadcrumbs, «Mi plan y mis módulos», secciones de Ajustes y ofertas de ampliación (solo admins). `layoutCacheKey` fuerza el recálculo al cambiar organización, plan, contrato, rol, seats, entitlements, flags o idioma. Administrar Garciloga, Harkat y Finanzas internas se excluyen siempre.

**Seguridad:** el compositor solo filtra y ordena destinos ya autorizados por servidor; no concede licencias ni rutas. Backend/RLS siguen siendo la autoridad.

## 4. Cotizador (modo seguro)
`lib/plan-quote.ts`: mínimo 5 seats, IVA 16 % visible, ahorro anual, términos, `chargeable:false`, recomendación del plan más barato que cubre los módulos y prevención de cobro duplicado (idempotencia, plan ya vigente).

## 5. Bloqueos y siguiente bloque
- Aprobación del owner para precios (`GARCILOGA_360_PLANS_APPROVED`, `..._APPROVAL_REF`, `..._CERTIFIED`).
- Mapear contratos reales a planes 360° (requiere migración y consentimiento; no hecho).
- Conectar `composeLayout` en `app/components/vivo-shell.tsx` e Inicio, y la página «Mi plan» (requiere guías Nara por AGENTS.md).
- Screening sin UI (PR #742 en borrador).
- Tema claro/oscuro y WCAG AA: verificación visual pendiente (NOT RUN).

## 6. Cotejo con la sección I del documento de requisitos (criterios de aceptación)
Fuente: `docs/commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md` (PR #742), sección I.

| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| 1 | Mismo contrato + permisos ⇒ mismo menú en web y Android | Cumplido en lógica; visual NOT RUN | Un solo `composeLayout` alimenta menú, búsqueda, Inicio y pestañas móviles |
| 2 | Cambiar organización/plan recalcula sin mezclar datos | Cumplido en lógica | `layoutCacheKey`; el contexto RLS se aplica solo a la organización para la que se leyó |
| 3 | Sin destello de módulos restringidos; URL/API rechazadas por guardas/RLS | Cumplido en lógica y RLS | Estado `loading` vacío. `tests/plan-layout-rls-postgres.test.mjs` ejecuta el SQL real de la migración 20261107090000 en PGlite: sin fuga entre empresas, empleado solo ve su seat, membresía/perfil/empresa inactivos no leen nada y `authenticated` no puede escribir derechos ni seats. Rutas en navegador: NOT RUN |
| 4 | «Mi plan» y Ayuda accesibles en todas las ofertas | Cumplido | Owner/admin ven la matriz; colaboradores, una vista de solo lectura (plan, seat y módulos activos leídos con RLS), sin contrato, precios ni compras. Guía Nara `panel-principal` |
| 5 | Empleado sin Ajustes empresariales, licencias, evaluaciones privadas ni Screening | Cumplido en menú | `ADMIN_ONLY`, `MIN_ROLE`; Screening oculto (sin UI) |
| 6 | No contratado solo en catálogo de ampliación, sin botones de pago | Cumplido | `myPlan`/`upgrades`; vista previa «Mi plan» sin checkout |
| 7 | Tests `plan×rol×seat×estado×organización×flags` | Cumplido | `tests/plan-layout-composer.test.mjs` + evidencia generada |

**Mínimo 360°:** el layout expone `review360` (≥12 evaluados con seat) para admins de Growth/Complete, con texto en 4 idiomas. La regla obligatoria se aplica en base de datos en la rama de 360° (ver sección 8).

## 7. Cierre del desarrollo (20-nov-2026)
| Superficie | Qué hace | Activación |
|---|---|---|
| Menú y búsqueda de escritorio | Ordena/filtra por plan, rol, seat, organización y flags | `GARCILOGA_ADAPTIVE_NAV=1` |
| Pestañas móviles | Solo quita pestañas fuera del plan/rol | `GARCILOGA_ADAPTIVE_NAV=1` |
| Inicio de empresa | Accesos rápidos con las mismas reglas | `GARCILOGA_ADAPTIVE_NAV=1` |
| Ajustes | Quita configuraciones de módulos fuera del plan verificado; el rol lo sigue resolviendo `settingsCatalog`; con contrato no verificado no se oculta nada | `GARCILOGA_ADAPTIVE_NAV=1` |
| Mi plan (owner/admin) | Tabla de planes propuestos + simulador: seats, anual/mensual, módulos requeridos, plan recomendado, IVA, ahorro y términos. Sin checkout | `GARCILOGA_360_PROPOSAL_PREVIEW=1` |
| Mi plan (colaboradores) | Solo lectura: plan, seat y módulos activos (RLS) | Siempre |
| Desempeño | Regla ≥12 en base de datos (rama `ccr-3e5be5e2`); aviso retirado de este PR | — |
| Screening | Aparece solo si el servidor envía el enlace **y** `GARCILOGA_SCREENING_BACKGROUND=1`; pantallas en la rama de la otra sesión (commit `f2ab92b`) | Ambas variables |

## 8. Decisiones del propietario (20-nov-2026)
- **Precios aprobados** (`OWNER-APPROVAL-2026-11-20`): Free/Aprende $39·$29/Profesional $79·$59 individual; Free Empresa, Core $25·$19, Workforce $39·$29, Growth $59·$45, Complete 360° $79·$59 por seat (mensual·anual equivalente), mínimo 5 seats de pago. Estado en catálogo: `approved_pending_certification`; `authorizedForCharge` sigue en `false`.
  - **Para cobrar falta:** certificación funcional, crear los precios en Stripe (Test y luego Live con aprobación explícita: `GARCILOGA_COMMERCIAL_LIVE_APPROVED`), conectar el checkout y configurar `GARCILOGA_360_PLANS_APPROVED=1`, `GARCILOGA_360_PLANS_APPROVAL_REF`, `GARCILOGA_360_PLANS_CERTIFIED=1`. Ninguno de estos pasos se hizo en este PR.
  - Contratos vigentes: conservan precio y derechos; la migración requiere consentimiento.
- **Regla de 12 evaluados en servidor: aprobada.** Ya está implementada a nivel base de datos en la rama `ccr-3e5be5e2-wh9qeg` (migración `20261119120000_perf_360_group_cycle_quota.sql`: `perf_360_open_cycle` lanza `PERF360_GROUP_MIN_12`, roster cerrado y créditos de ciclo). Esa rama redefine la casilla de Desempeño como hasta 270° y abre el 360° en `/desempeno/360`; por eso este PR **retira** su aviso informativo del formulario para no chocar ni dar un significado erróneo. El compositor conserva `review360` para la UI.

## 9. Cobro en modo prueba (Stripe Test)
- Precios: `scripts/garciloga-360-stripe-test-prices.mjs` (idempotente, `gc360_<plan>_month|year`, aborta con `livemode=true`). **NOT RUN:** no hay llave de prueba en esta sesión.
- Checkout de prueba: `lib/plan-360-checkout.ts` (validación pura) y `lib/plan-360-checkout-server.ts`. Solo owner/admin, mínimo 5 seats, bloquea duplicados (`ALREADY_ACTIVE`, `USE_PLAN_CHANGE_FLOW`), idempotencia por solicitud, aborta si Stripe responde en modo real. UI «Probar la compra (modo prueba)» en «Mi plan» con `GARCILOGA_360_TEST_CHECKOUT=1` + `STRIPE_TEST_SECRET_KEY=sk_test_…`.
- Activación tras el pago (Stripe Test):
  - SQL **borrador** `docs/commercial/sql/DRAFT_20261121_garciloga_360_test_modules.sql` (fuera de `supabase/migrations/`, no se aplica solo): registra `plan360_core|workforce|growth|complete_360` en `commercial_modules` (`commercial-v1`, por seat).
  - Webhook exclusivo de prueba `/api/garciloga-360/test-webhook`: apagado salvo `GARCILOGA_360_TEST_CHECKOUT=1`, `GARCILOGA_360_TEST_WEBHOOK=1` y `STRIPE_TEST_WEBHOOK_SECRET_GARCILOGA_360`; firma verificada; rechaza eventos y suscripciones en modo real.
  - `lib/plan-360-webhook.ts` registra cada artículo con `commercial_apply_stripe_item` (idempotente) → `commercial_recompute_entitlements` deriva `plan360_<plan>` con el límite de seats comprado. Factura no pagada ⇒ `incomplete`; cancelación ⇒ `canceled`.
  - El menú reconoce `plan360_<plan>` como plan 360°, y solo filtra por él si los planes nuevos están activados (`GARCILOGA_360_PLANS_*`).
  - **Para encenderlo:** aplicar el borrador en QA, crear precios Test, registrar el endpoint en Stripe Test con su secreto y encender las variables. **NOT RUN** en esta sesión.

## 10. Evidencia en QA (21-nov-2026)
Proyecto Supabase `garciloga-qa` (`lfbviwinvgcydgcpfezp`). Producción (`codezero`) **no se tocó**.
1. Dependencias verificadas: 4 tablas comerciales y `commercial_apply_stripe_item` / `commercial_recompute_entitlements` presentes; 0 filas `plan360_*` previas.
2. **Aplicado** el borrador `DRAFT_20261121_garciloga_360_test_modules.sql` (aprobado por el propietario): 4 filas `plan360_core|workforce|growth|complete_360` en `commercial_modules`.
3. Prueba de punta a punta con evento sintético dentro de una transacción revertida a propósito:
   - `commercial_apply_stripe_item` → `applied`; derecho `plan360_growth` con 12 seats, activo y vigente. **PASS**
   - Cancelación → derecho inactivo. **PASS**
   - Mismo evento repetido → `duplicate` (idempotente). **PASS**
4. Verificación posterior: 0 eventos, 0 suscripciones y 0 derechos de la prueba en QA; solo permanecen los 4 módulos.

Pendiente para el flujo completo con Stripe Test: llave `sk_test_`, crear precios, registrar el webhook de prueba y encender las variables en un entorno con esta base de QA.

## 11. Inicio por rol, breadcrumbs, ampliaciones y traducciones (21-nov-2026)
- **Inicio para todos los roles:** con `GARCILOGA_ADAPTIVE_NAV=1` el shell pinta en `/inicio` la franja «Tus módulos» con los accesos rápidos del layout compuesto (mismo origen que el menú). Así se adapta igual para propietario, administrador, manager, empleado y espacio personal sin tocar los Inicios existentes, que están fijados por pruebas visuales y por evidencia de Nara.
- **Breadcrumbs:** en las demás páginas, la misma franja muestra la ruta derivada del layout; solo para destinos presentes en él.
- **Ampliaciones:** en «Mi plan» (owner/admin, vista previa), con un plan 360° verificado se lista qué agrega cada plan superior (`upgrades` del compositor). Sin botón de compra.
- **Traducciones:** 38 textos nuevos de «Mi plan», simulador, compra de prueba y franja traducidos a EN/PT/FR en `*-complete.json` y registrados en `complete-source.json`; los componentes de cliente usan el traductor de cliente.
