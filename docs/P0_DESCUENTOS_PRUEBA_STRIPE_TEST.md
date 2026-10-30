# P0 · Descuentos · Prueba E2E con Stripe en modo prueba

Preview de Vercel de la rama `ccr-90a77fd1-fn0hya` (proyecto `codezero`) conectada a **garciloga-qa**.
La migración `p0_commercial_discounts` ya está aplicada en QA. Producción no se toca.

## Ya configurado (variables de preview, solo para esta rama)

`NEXT_PUBLIC_SUPABASE_URL` (QA), `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (pública de QA),
`CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_SANDBOX_PROJECT_REF`,
`GARCILOGA_P0_DISCOUNT_OWNER=1`, `GARCILOGA_P0_DISCOUNT_PREVIEW=1`, `GARCILOGA_P0_DISCOUNT_CHECKOUT=1`.

La clave real de Stripe solo existe en producción, así que la preview **no puede cobrar en real**.

## Falta (secretos: los agrega una persona en Vercel → Settings → Environment Variables)

Todas con alcance **Preview**, rama `ccr-90a77fd1-fn0hya`, tipo **Sensitive**:

| Variable | Valor |
|---|---|
| `SUPABASE_SECRET_KEY` | Clave secreta de **garciloga-qa** (no la de producción) |
| `STRIPE_SECRET_KEY` | `sk_test_...` |
| `GARCILOGA_STRIPE_TEST_SECRET_KEY` | El mismo `sk_test_...` |
| `STRIPE_STARTER_PRICE_ID` y `GARCILOGA_STRIPE_TEST_STARTER_PRICE_ID` | Precio de prueba: Starter, mensual, MXN, 249.00 |
| `STRIPE_PRO_PRICE_ID` y `GARCILOGA_STRIPE_TEST_PRO_PRICE_ID` | Precio de prueba: Pro, mensual, MXN, 699.00 |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` del endpoint de prueba (paso 2) |
| `NEXT_PUBLIC_APP_URL` | URL de la preview de esta rama (tipo Plain) |

## Pasos en Stripe (modo prueba)

1. **Cupón**: Productos → Cupones → Nuevo: porcentaje **20 %**, duración **Una vez**,
   aplicable solo al producto Starter de prueba. Anota su ID.
2. **Webhook**: Developers → Webhooks → endpoint `https://<preview>/api/stripe/webhook`,
   eventos `checkout.session.completed` y `customer.subscription.*`. Copia el `whsec_...`.
3. Redespliega la preview para que tome las variables.

## Guion de prueba

| # | Acción | Resultado esperado |
|---|---|---|
| 1 | El owner de QA abre `/admin/p0-discounts` y crea un descuento de 20 % para un usuario de prueba, plan Starter, con el ID del cupón y un máximo de 1 uso | Se guarda; en `p0_discount_grant_events` aparece `created` |
| 2 | Con el usuario de prueba: `GET /api/p0/discount-preview?plan=starter` | `subtotalCents 24900`, `discountCents 4980`, `totalCents 19920` |
| 3 | Checkout Starter mensual, tarjeta `4242 4242 4242 4242` | Stripe muestra 199.20 MXN y una reserva en `reserved` |
| 4 | Completa el pago | La reserva pasa a `captured`, `redemptions = 1`, aparece el evento `captured` y el plan queda en `starter` |
| 5 | Repite el checkout con el mismo usuario | Sin descuento (uso único) |
| 6 | Usuario sin descuento | Precio público completo, 249.00 |
| 7 | Revoca el descuento en `/admin/p0-discounts` | `active=false`, aparece el evento `revoked` |

Consulta de verificación en QA:
```sql
select g.percent_off,g.redemptions,r.status,r.stripe_checkout_session_id
from public.p0_discount_grants g left join public.p0_discount_checkout_reservations r on r.grant_id=g.id;
```
