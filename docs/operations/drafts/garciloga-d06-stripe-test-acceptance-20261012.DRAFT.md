# D06 · Stripe Test: escenarios, prerequisitos y NO GO (BORRADOR)
Fecha: 12/oct/2026. El conector Stripe actual solo muestra cuenta en **Live mode**. No se invocó Stripe Test ni se efectuaron cargos; la falta de una conexión Test separada es un bloqueo verificable.
La suscripción anual se mantiene apagada y las tarifas anuales no han sido aprobadas. **No crear precios Live o Test por inferencia.**
Referencia: `lib/stripe-test-readiness.ts` (exige cinco variables exclusivas de Test, secret con prefijo test) y `lib/garciloga-annual-pricing-d06-draft.ts` (simulación sin llamadas API).
| Caso | Evidencia para aprobar | Estado |
|---|---|---|
| ST-01 | Credenciales sk_test, webhook secret test y endpoint aislado fuera de chat | BLOQUEADO |
| ST-02 | Catálogo Test Starter/Pro con price IDs propios, sin mezclar Live | BLOQUEADO |
| ST-03 | Checkout mensual Test Starter, plan correcto y monto exacto | BLOQUEADO |
| ST-04 | Checkout mensual Test Pro, cuotas correctas | BLOQUEADO |
| ST-05 | Evento firmado, rechazo de firma inválida y tolerancia a reintentos | BLOQUEADO |
| ST-06 | Webhook duplicado/out-of-order no factura doble ni cambia permisos | BLOQUEADO |
| ST-07 | Pago rechazado/recuperación: no inventar saldo ni desbloqueo | BLOQUEADO |
| ST-08 | Cancelación, expiración y renovación con estado real | BLOQUEADO |
| ST-09 | Prorrateo/cambio de plan con importe cotejado | BLOQUEADO |
| ST-10 | Cross-tenant: empresa A no ve factura/plan empresa B | BLOQUEADO |
| ST-11 | IVA/CFDI MXN, tratamiento fiscal y textos aprobados por revisor competente | PENDIENTE |
| ST-12 | Anual solo después de precio, costo, términos y aprobación comercial | ON HOLD |
| ST-13 | Idempotencia de compras/reintentos con webhook Test verificable | BLOQUEADO |
| ST-14 | Cuota por evaluaciones (hipótesis 5 MXN) y margen sostenible | SIMULADOR BORRADOR |
Regla de NO GO: **sin modo Test real, sin decisión de tarifa anual o sin revisión fiscal, NO habilitar anual y NO tocar Stripe Live**. La actual integración puede continuar vendiendo planes mensuales según la configuración existente, no por esta especificación.
Para reanudar se necesita el propietario habilite Test en su conexión Stripe y configure secretos solo en proveedor seguro (nunca copiarlos al chat). No implica coste ni cambio de producción por sí solo.
