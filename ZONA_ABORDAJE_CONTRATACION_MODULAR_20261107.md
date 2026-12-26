# Zona de abordaje · Contratación modular v1

**Estado:** FUSIONADO en `main` · **NO desplegado** · **apagado por bandera** · espera la orden del propietario.
**PR:** #491 · **Migración:** `supabase/migrations/20261107090000_commercial_modules_entitlements.sql` · **Pendiente de aplicar.**
**Reporte técnico completo:** `COMMERCIAL_MODULES_V1.md`.

> Fusionar no despliega: `vercel.json` tiene `git.deploymentEnabled: false`.
> Aunque se despliegue, nada se vende ni cobra mientras `GARCILOGA_COMMERCIAL_V1` no sea `1`.
> El código solo acepta llaves `sk_test_`. Para usar Stripe Live hace falta una aprobación aparte.

## Qué incluye
- **Catálogo central** (`lib/commercial-catalog.ts`): planes, módulos, paquetes, servicios, Garciloga Talent, Oportunidades y asientos. Los precios se toman de las fuentes ya aprobadas y no hay precios nuevos.
- **Accesos por empresa y por módulo:** `has_module_access(org, módulo)` responde si una persona puede usar un módulo, con RLS y aislamiento entre empresas.
- **Asientos:** asignación con límite contratado. Si se reducen asientos, se conservan las asignaciones más antiguas.
- **Stripe (modo Test):**
  - Compra.
  - Upgrade: solo cobra lo que se agrega y se confirma.
  - Downgrade y cancelación: surten efecto al final del periodo pagado.
  - Los precios de lo que el cliente ya tiene no cambian.
- **Registro de cambios** que no se puede editar ni borrar. Además, la cuenta del CRM pasa a `won` cuando la empresa paga su primer módulo, y hay un tablero solo para staff.
- **Flujos que no cambian:** checkout de planes, asientos de empresa, Talent y Oportunidades.

## Orden obligatorio
Primero la migración, luego el despliegue y al final la bandera.
Si se despliega sin la migración, no pasa nada visible porque la bandera está apagada. Aun así, **no actives la bandera sin la migración**.

### 0. Revisión previa en producción (`codezero`, ref `kwfzhpapvpdatdfwhouf`)
La migración depende de tablas que ya deben existir. Ejecuta esto en el SQL Editor:
```sql
select to_regclass('public.organizations') is not null as orgs,
       to_regclass('public.organization_memberships') is not null as membresias,
       to_regclass('public.organization_contracts') is not null as contratos,
       to_regclass('public.crm_accounts') is not null as crm,
       to_regclass('public.commercial_modules') is null as aun_no_aplicada; -- esperado: todo true
```
- `talent_finance_subscriptions` es opcional. Si no existe porque las migraciones de Talent del 5/nov siguen pendientes, el backfill de Talent se omite sin error.
- Si después se aplican las migraciones de Talent, sus suscripciones **no** se copiarán solas. Ejecuta el bloque `do $$ … $$;` del backfill de Talent y luego `select commercial_recompute_entitlements(...)`. Están al final del archivo de migración.

### 1. Aplicar la migración
Primero en **QA** (`garciloga-qa`, ref `lfbviwinvgcydgcpfezp`) y después en producción.
- **Desde Claude:** pide "aplica la migración de contratación modular en QA" y aprueba la tarjeta de Supabase.
- **Manual:** ve a Supabase, entra a SQL Editor, pega el archivo completo y ejecútalo. Va en una sola transacción, así que si falla no queda nada a medias.

La migración no modifica `organization_contracts`, `talent_finance_*`, `account_entitlements` ni `account_addons`. Solo las lee para copiar los accesos vigentes, sin importes.

### 2. Verificar
```sql
select (select count(*) from public.commercial_modules) as modulos,              -- esperado: 18
       (select count(*) from pg_proc where proname in ('has_module_access','commercial_my_role','commercial_apply_stripe_item',
         'commercial_recompute_entitlements','commercial_assign_seat','commercial_release_seat','commercial_expire_entitlements','commercial_dashboard')) as funciones; -- esperado: 8
select relname, relrowsecurity from pg_class
 where relname in ('commercial_modules','organization_module_subscriptions','organization_module_entitlements','organization_module_seats','commercial_audit_log','commercial_stripe_events'); -- RLS = true en las 6
-- El espejo de contratos debe coincidir con los contratos vigentes:
select (select count(*) from public.organization_contracts where active and valid_until>now()) as contratos_vigentes,
       (select count(*) from public.organization_module_entitlements where entitlement_key='plan_enterprise' and active) as espejo; -- deben ser iguales
-- Sin importes en el backfill:
select count(*) from public.organization_module_subscriptions where unit_amount_cents is not null; -- esperado: 0
```

### 3. Desplegar (solo con orden del propietario)
Haz un despliegue manual de `main` en Vercel. La bandera sigue apagada, así que el comportamiento es el mismo que hoy.
Lo único visible es `GET /api/commercial/catalog`, que es público y no expone IDs de Stripe.

### 4. Simulación en Stripe Test (antes de activar nada)
1. En Stripe **Test**, corre `STRIPE_SECRET_KEY=sk_test_... npm run test:commercial:stripe-test`. El script crea los Prices `gc_<módulo>_month` con el importe del catálogo y simula compra, upgrade, downgrade programado y cancelación. Al terminar limpia lo que creó. Con una llave Live se niega a correr.
2. Resultado esperado: `compra OK`, `upgrade OK`, `downgrade programado… OK`, `cancelación… OK`, `limpieza OK`.

### 5. Activar en preview (Test Mode)
En un entorno **Preview** de Vercel con `STRIPE_SECRET_KEY=sk_test_…`:
- Pon `GARCILOGA_COMMERCIAL_V1=1`.
- Las variables `GARCILOGA_READY_TUTOR=1` y `GARCILOGA_READY_CUSTOMER_SUCCESS=1` son opcionales: sin ellas, esos módulos no se venden.
- Deja `GARCILOGA_COMMERCIAL_GRACE_DAYS` vacía (0 días de gracia) hasta que el propietario defina la política.

### 6. Prueba de humo en preview
1. Como admin de la empresa A, haz `POST /api/commercial/checkout` con `[{key:"tool_labs",quantity:1}]` y paga con la tarjeta `4242 4242 4242 4242`. Después revisa que `GET /api/commercial/entitlements?organization=A` muestre `tool_labs`.
2. Como miembro de la empresa B, pide los accesos de la empresa A. Debe responder **403**.
3. Como miembro de A que no es admin, intenta un checkout. Debe responder **403**.
4. Prueba un pago fallido con la tarjeta `4000 0000 0000 0341`. El acceso no debe activarse.
5. Cancela desde `/api/commercial/change` con `target: []` y `confirm: true`. El acceso se mantiene hasta el fin de periodo.
6. Revisa en `commercial_audit_log` los eventos `entitlement_granted`, `subscription_item_*` y, después de la cancelación, `entitlement_revoked`.
7. Corre `BASE_URL=<url preview> npm run test:commercial:e2e`. Es advisory.

### 7. Producción
- Con Stripe **Test**, el owner puede activar la bandera sin más aprobación.
- **Stripe Live requiere aprobación específica del propietario.** Además de la llave Live, configura `GARCILOGA_COMMERCIAL_LIVE_APPROVED=1` y `GARCILOGA_COMMERCIAL_LIVE_APPROVAL_REF=<referencia de la aprobación>`, y crea los Prices Live `gc_*`. El código rechaza un Price cuyo importe no coincida con el catálogo.
- Cron opcional: `/api/cron/commercial-expiry` necesita `Authorization: Bearer $CRON_SECRET` y no está en `vercel.json`. No es necesario para negar el acceso, porque el acceso vencido ya se niega cada vez que se consulta.

## Reversión
- **Inmediata:** pon `GARCILOGA_COMMERCIAL_V1=0`. El webhook deja de procesar este flujo y las rutas de compra y cambio responden 404. Los demás flujos no se ven afectados.
- **Código:** revierte el merge de #491 y vuelve a desplegar.
- **Tablas:** pueden quedarse porque no afectan a nada más. No borres `commercial_audit_log`.

## Pruebas al fusionar
- `npm run test:commercial` (catálogo 7/7 y PGlite con la migración real): PASS.
- Regresión Stripe, asientos, Talent, Oportunidades y modular-offers: PASS 45/45.
- `npx tsc --noEmit`: PASS.
- E2E de fronteras de API en local, con la bandera apagada: PASS 6/6.
- Simulación en Stripe Test: NOT RUN (falta una llave `sk_test_`).
- E2E con usuarios autenticados: NOT RUN (advisory).

## Decisiones pendientes del propietario
1. Política de gracia por impago (días).
2. Precio de los asientos Enterprise y de los servicios "desde". Siguen fuera de venta mientras no tengan precio aprobado.
3. Activar Tutor y Customer Success para la venta (banderas `GARCILOGA_READY_*`).
4. Paso a Stripe Live.
