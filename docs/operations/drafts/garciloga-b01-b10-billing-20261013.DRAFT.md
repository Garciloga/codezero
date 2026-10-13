# Garciloga · B01–B10 · cierre de código en borrador · 13/oct/2026

**Estado:** DRAFT, sin habilitación de pagos, sin despliegue ni certificación E2E.
**Origen:** PR #59 billing (rama `feature/garciloga4-prelaunch-billing-20261011`).
**Referencia:** PR #64 (rama `integration/garciloga-complete-next-release-20261012`) es otro candidato Draft, NO fusionado aquí. Zona de abordaje #76 solo acepta código certificado, no inventarios.

## Entregable adicional sin duplicación
- `lib/garciloga4-company-seat-draft.ts`: política **pura, NO conectada** a Stripe, RPC ni endpoints. Exige objetos Stripe TEST verificados por el servidor, coincidencia order/tenant/customer/subscription, factura `paid`, único precio base, cantidad facturada idéntica, fechas de línea coincidentes, periodo no expirado y consumo <= licencias. Nunca interpreta `livemode:true` como prueba.
- `tests/garciloga4-company-seat-draft.test.mjs`: diez pruebas sintéticas B01–B10. NO son Stripe Test remoto, no verifican firma webhook, no sustituyen RLS ni transacciones.
- Reutiliza las convenciones existentes de `lib/seat-policy.ts`, `lib/garciloga4-renewal-reconciliation.ts` y `lib/garciloga4-cycle-quota.ts`. No modifica precios, productos ni planes.

## Matriz de alcance y pendientes
| Caso | Regla sintética cubierta | Gate aún obligatorio |
| --- | --- | --- |
| B01 | factura mensual y licencia base | checkout y webhook firmados en Stripe Test |
| B02 | periodo anual por fechas | Test Clock anual, límites y costos aprobados |
| B03 | impago y cambio pendiente no amplían derechos | dunning/reintento reales y periodo pagado |
| B04 | replay/factura tardía no regresa periodo | claim SQL atómico y carreras concurrentes |
| B05 | organización, cliente y suscripción deben coincidir | RLS de dos empresas, Auth real |
| B06 | live rechazado, base única | secretos TEST aislados, línea de factura real |
| B07 | cambios de asientos exigen factura coincidente | upgrade/downgrade/prorrateo y uso actual |
| B08 | fechas de factura = periodo de proveedor | múltiples ítems y ventanas reales |
| B09 | corrupción de grant anterior bloquea cambios | backfill, rollback y auditoría DB |
| B10 | gestión por owner/admin de la misma empresa | políticas RLS/RPC y revocación de rol |

## Hallazgo de seguridad NO RESUELTO
El flujo actual `lib/seat-billing.ts` usa `latest_invoice.status === paid` sin comprobar que la **línea de factura** corresponda al precio/cantidad/periodo actual. En una actualización de cantidad o un invoice anterior esto podría conceder licencias incorrectas. La SQL existente `sync_company_seat_subscription` también desactiva un contrato en cobro fallido sin garantizar preservar el periodo previamente pagado. **No conectar la política pura ni activar flags hasta diseñar transacción con bloqueo, preservar acceso pagado y pasar QA de Stripe Test + Supabase aislado.**

## Requisitos de salida
1. Verificar credenciales Stripe `sk_test_` y `pk_test_` exclusivamente en entorno privado aislado; comprobar `livemode:false`. No usar conector Live para pruebas.
2. Stripe Test: checkout mensual/anual, webhooks firmados, reintentos, factura fuera de orden, cancelación, recuperaciones y cambio de asientos.
3. PostgreSQL/Supabase **aislado**: aplicar únicamente migración revisada, RLS real con dos empresas, RPC atómico, rollback y concurrencia. No usar Supabase productivo.
4. Integrar en endpoint bajo flag OFF, con tests de permisos y regresión, **solo después** de que el contrato de factura y el RPC sean consistentes.
5. CI de SHA final, TypeScript, seguridad, navegador, Android, ES/EN/PT/FR, revisión humana de pagos/legales y aprobación expresa.

**No se realizó:** checkout real, transacción Stripe, cobro, gasto, correo, cambio de precio, SQL remoto, merge a `main`, deploy, habilitación comercial.
