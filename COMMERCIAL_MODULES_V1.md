# Contratación modular v1 — reporte de auditoría, implementación y compatibilidad

Fecha: 2026-11-03. Rama: `claude/garciloga-modular-billing-iaehvk`.
Estado: **código + migración listos para revisión. Nada aplicado en producción, cero cargos, cero cambios en Stripe Live.**

## 1. Auditoría de lo existente

| Producto / ítem | Fuente de precio | Flujo de cobro actual | Derechos actuales |
|---|---|---|---|
| Planes Free / Starter / Pro | `lib/modular-offers.ts#BASE_PRICES`, tabla `plans` | `app/api/stripe/checkout` + webhook (`profiles.plan_name`) | `account_entitlements`, cuotas `consume_quota` |
| Enterprise (contrato) | precio por contrato firmado (no en código) | manual, `organization_contracts` | `organization_contracts.seat_limit/valid_until` |
| Asientos empresa | precio del plan base (`billing-currency.ts`) | `api/stripe/seats`, `lib/seat-billing.ts` | `company_seat_orders`, `sync_company_seat_renewal` |
| Addons v2 (Tutor, rutas, simulador, labs, paquetes de rutas, mentoría, diagnóstico) | `ADDON_OFFERS` | **ninguno** (solo cotizador `/modular-preview`, bloqueado) | Tutor: `account_addons` (por usuario) |
| Complementos técnicos | `technical-addon-offers.ts` | ninguno (`TECHNICAL_CHECKOUT_ENABLED=false`) | — |
| Oportunidades | `opportunity-pricing.ts` | `opportunities-v1` (webhook dedicado) | `account_addons` |
| Garciloga Talent (Desk/Growth/Scale, servicios, headhunting, RPO) | `lib/talent/finance/catalog.ts` | Stripe propio (`talent_finance_*`, lease separado) | `talent_finance_subscriptions` |

Hallazgos: no existía un catálogo único ni derechos **por empresa y por módulo**; los addons
v2 no tenían ruta de cobro; Talent y Oportunidades tenían flujos aislados que funcionan y no deben romperse.

## 2. Qué se entrega

| Pieza | Archivo |
|---|---|
| Catálogo central (39 ítems: bases, módulos, paquetes, servicios, Talent, Oportunidades, asientos) | `lib/commercial-catalog.ts` |
| Reglas de combinación (base requerida, exclusiones, inclusiones Pro, mín./máx. de asientos) | `validateCombination` |
| Estado Stripe → derechos (solo `active/trialing` con factura pagada; `past_due` solo en gracia) | `resolveEntitlements`, `commercial_recompute_entitlements` |
| Upgrades / downgrades / cancelaciones | `planChange`, `changeCommercialSubscription` |
| Migración: catálogo, ítems contratados, derechos, asientos, auditoría, idempotencia, RLS, CRM, tablero | `supabase/migrations/20261107090000_commercial_modules_entitlements.sql` |
| Webhook (aditivo, detrás de `GARCILOGA_COMMERCIAL_V1=1`) | `app/api/stripe/webhook/route.ts` → `syncCommercialEvent` |
| API | `/api/commercial/{catalog,entitlements,checkout,change,seats}`, `/api/cron/commercial-expiry` |
| Guardia backend para módulos | `requireModule()` / `public.has_module_access(org, entitlement)` |

### Reglas comerciales implementadas
- **No se inventan precios.** Cada importe se lee de su fuente aprobada; Enterprise, asientos y
  servicios "desde" quedan con `priceCents=null` y **no vendibles**. Una prueba verifica la igualdad.
- Stripe Price se resuelve por `lookup_key = gc_<módulo>_month` y se **rechaza si su importe difiere** del catálogo (`PRICE_MISMATCH`).
- **Sin nuevos cargos a clientes existentes:** ítems vigentes conservan su `price_id` (contrato congelado);
  solo se cobra lo que el administrador agrega y confirma (`confirm:true`, vista previa con `invoices.createPreview`).
  Altas con `payment_behavior: pending_if_incomplete` → si el pago falla, no se aplica ni se activa.
- Bajas y reducciones de asientos: **al final del periodo pagado** (Subscription Schedule, `proration_behavior: none`), sin reembolsos automáticos.
- Gracia por impago: **0 días** por defecto (`GARCILOGA_COMMERCIAL_GRACE_DAYS`, máx. 30) — requiere decisión del owner.
- Readiness: módulos con readiness (Tutor, Customer Success) solo se venden con `GARCILOGA_READY_*=1`; las 8 rutas futuras nunca.
- **Stripe solo en Test Mode** (`assertCommercialStripeMode`). Live exige `GARCILOGA_COMMERCIAL_LIVE_APPROVED=1` **y** `GARCILOGA_COMMERCIAL_LIVE_APPROVAL_REF`.

### Seguridad y aislamiento
- Todas las tablas nuevas con RLS; escritura solo `service_role` o funciones `security definer` con verificación de rol.
- Derechos visibles solo para miembros activos de la empresa; importes/IDs Stripe solo para admins de esa empresa; auditoría solo admins/staff.
- `has_module_access` evalúa siempre a `auth.uid()` (no permite consultar a terceros); `anon` sin acceso.
- Ítems de Stripe atados a empresa + customer (`ITEM_OWNER_MISMATCH`); eventos idempotentes y con orden (`stale`).
- `commercial_audit_log` es append-only (trigger rechaza UPDATE/DELETE).

### Agregar un módulo nuevo (sin reconstruir pagos)
1. Agregar el precio aprobado en su fuente y la entrada en `lib/commercial-catalog.ts`.
2. `insert into commercial_modules(...)` (migración pequeña).
3. Crear el Price en Stripe con `lookup_key gc_<key>_month`.
4. Proteger la ruta con `requireModule(supabase, org, '<entitlement>')`.

## 3. Compatibilidad con la infraestructura existente

| Componente | Impacto |
|---|---|
| Checkout de planes, seats, Oportunidades, Talent | **Sin cambios.** El catálogo los referencia con `flow: legacy:*` y el checkout modular los rechaza. |
| Webhook Stripe | Un bloque aditivo detrás de bandera; solo procesa suscripciones `metadata.garciloga_billing=commercial-v1`. Con bandera apagada, comportamiento idéntico. Pruebas existentes de webhook/seats/Talent/Oportunidades: 45/45 PASS. |
| `organization_contracts`, `talent_finance_subscriptions` | Solo lectura en backfill → espejo `legacy_mirror` sin importes. Verificado byte a byte que no cambian. |
| `account_entitlements`, cuotas, `account_addons` | Sin cambios (derechos individuales siguen igual). |
| CRM (`crm_accounts`) | Trigger: al activarse el primer ítem pagado, `lead/contacted/demo/proposal → won`. Nunca toca `lost` ni baja etapa. |
| Dashboards | `commercial_dashboard()` (solo staff) une ítems, empresa y etapa CRM. |
| Vercel cron | `/api/cron/commercial-expiry` creado; **no** agregado a `vercel.json` (el acceso ya se niega en lectura por `valid_until`). Programarlo es opcional. |
| `lib/position-curricula/published.json` | Sin cambios. |

## 4. Resultados de pruebas (evidencia real)

| Suite | Resultado |
|---|---|
| `tests/commercial-catalog.test.mjs` (unit/contrato catálogo↔SQL) | **PASS 7/7** |
| `scripts/commercial-modules-db-check.mjs` (integración PGlite: RLS, aislamiento, activación, revocación, gracia, expiración, seats, paquetes, idempotencia, CRM, auditoría, backfill) | **PASS** |
| Regresión Stripe/seats/Talent/Oportunidades/modular-offers | **PASS 45/45** |
| `tsc --noEmit` | **PASS** |
| E2E `tests/e2e/commercial-modules.spec.mjs` contra `next dev` local (Supabase ficticio, bandera apagada) | **PASS 6/6** — cubre fronteras anónimas/cross-origin; *no* cubre compra autenticada |
| `scripts/commercial-stripe-test-mode.mjs` (compra, upgrade, downgrade programado, cancelación en Stripe Test) | **NOT RUN** — no hay `sk_test_` en este entorno |
| E2E autenticado con Supabase real + Stripe Test | **NOT RUN** |

Las pruebas de BD detectaron y se corrigieron dos defectos durante el desarrollo
(recorte de asientos conservaba al más reciente; `minSeats` de `technical_teams` no heredaba el mínimo de 5).

## 5. Pendiente / requiere aprobación del owner
1. Aplicar la migración en un branch de Supabase y luego en producción.
2. Crear Prices de Test con `lookup_key gc_*` y correr `npm run test:commercial:stripe-test`.
3. Definir política de gracia por impago.
4. Activar `GARCILOGA_COMMERCIAL_V1=1` (primero en preview con `sk_test_`).
5. Cualquier uso en Stripe Live: aprobación explícita + referencia.
6. Precio de asientos Enterprise y servicios "desde": se mantienen fuera de venta hasta tener precio aprobado.
