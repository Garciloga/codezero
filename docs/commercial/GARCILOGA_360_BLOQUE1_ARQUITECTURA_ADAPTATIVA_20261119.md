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
