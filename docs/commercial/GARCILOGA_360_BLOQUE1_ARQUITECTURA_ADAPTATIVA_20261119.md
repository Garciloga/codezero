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

**Mínimo 360°:** el layout expone `review360` (≥12 evaluados con seat) para admins de Growth/Complete, con texto en 4 idiomas. En Desempeño, al marcar «Permitir evaluación 360°», se muestra un aviso informativo con la cobertura (miembros activos/12), con `GARCILOGA_ADAPTIVE_NAV=1`. No bloquea: la regla obligatoria debe aplicarse en servidor al iniciar el ciclo 360° (trabajo del PR de 360°).

## 7. Cierre del desarrollo (20-nov-2026)
| Superficie | Qué hace | Activación |
|---|---|---|
| Menú y búsqueda de escritorio | Ordena/filtra por plan, rol, seat, organización y flags | `GARCILOGA_ADAPTIVE_NAV=1` |
| Pestañas móviles | Solo quita pestañas fuera del plan/rol | `GARCILOGA_ADAPTIVE_NAV=1` |
| Inicio de empresa | Accesos rápidos con las mismas reglas | `GARCILOGA_ADAPTIVE_NAV=1` |
| Ajustes | Quita configuraciones de módulos fuera del plan verificado; el rol lo sigue resolviendo `settingsCatalog`; con contrato no verificado no se oculta nada | `GARCILOGA_ADAPTIVE_NAV=1` |
| Mi plan (owner/admin) | Tabla de planes propuestos + simulador: seats, anual/mensual, módulos requeridos, plan recomendado, IVA, ahorro y términos. Sin checkout | `GARCILOGA_360_PROPOSAL_PREVIEW=1` |
| Mi plan (colaboradores) | Solo lectura: plan, seat y módulos activos (RLS) | Siempre |
| Desempeño | Aviso de cobertura 360° (≥12) | `GARCILOGA_ADAPTIVE_NAV=1` |
| Screening | Aparece solo si el servidor envía el enlace **y** `GARCILOGA_SCREENING_BACKGROUND=1`; pantallas en la rama de la otra sesión (commit `f2ab92b`) | Ambas variables |
