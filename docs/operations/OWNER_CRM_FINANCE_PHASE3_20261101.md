# Garciloga — Dirección CRM/Finanzas fase 3 · 01/11/2026

Rama: `feat/owner-crm-actions-budgets-20261101`. PR apilado sobre #412, que a su vez depende de #408.

## Implementado
- Ficha CRM 360: registrar notas y próximos pasos, mover etapas permitidas con motivo de pérdida y enlazar organización al cerrar venta. Se usan las RPC existentes `crm_add_note` y `crm_move_stage` para preservar histórico y reglas.
- API owner-only: origen confiable, cuenta autenticada, owner activo, bloqueo de sesión de soporte, límite de tasa, límite de formulario y validación de fechas, etapas y UUID.
- Presupuestos mensuales por proveedor en MXN neto, almacenados por contrato FinOps mediante `owner_vendor_budgets`, control de versiones y solicitud idempotente, RPC `owner_set_vendor_budget_v1`, auditoría obligatoria.
- Panel `/admin/direccion/finanzas/presupuestos`: meta vs base neta de facturas FinOps pagadas en el mes con movimiento de gasto confirmado; no atribuye gastos de origen desconocido ni pagos Stripe a proveedor.
- Fuente del gasto: `finops_payments` → `finops_invoices` → `finance_entries`; USD convertido usando FX documentado en cada factura; cualquier FX o paginación incompleta oculta totales definitivos.
- Navegación desde Finanzas de Dirección.
- Pruebas `tests/owner-phase3.test.mjs` incorporadas en prebuild, junto a fases 1 y 2.

## Validación QA (sin producción)
- Migración en QA mediante SQL directo con sus permisos; archivo fuente controlado en `supabase/migrations/20261104120000_owner_vendor_budgets.sql`. La ejecución directa en QA no crea historial en `supabase_migrations`; reconciliarlo antes de correr migraciones automáticas.
- RLS activado. Sin permisos directos SELECT a anon/authenticated ni EXECUTE de la RPC; service_role sí puede invocar.
- Prueba rollback: crear meta → replay idéntico → actualización → versión obsoleta rechazada → actor ajeno rechazado → auditoría exacta. PASS.
- Verificación posterior: cero presupuestos ficticios, cero proveedores ficticios y cero eventos de auditoría ficticios; tres índices FK creados.
- Avisos informativos del advisor: «RLS Enabled No Policy» es una denegación intencional para el acceso público; RLS permanece activo con service_role únicamente. Índices FK corregidos.
- Prebuild y Preview Vercel requieren cotejar SHA. Pruebas autenticadas reales y E2E siguen pendientes.

## Precauciones contables y comerciales
- Un presupuesto es un objetivo, no una deuda. Ni su alta ni su modificación realizan pagos.
- Un contrato empresarial **no** es prueba de pago Stripe. El CRM solo conecta contratos internos mediante organization_id; no existe hoy un vínculo Stripe cliente/contrato suficientemente verificado para imputar ingresos a una oportunidad. Mantenerlo explícitamente como **no conciliado/no atribuible**.
- La conciliación Stripe global existente continúa separada. La fase pendiente debe verificar identidad del cliente, moneda, Price ID, periodo, estado de suscripción, pagos, reembolsos y disputas antes de alimentar indicadores por cuenta. No extrapolar ventas a MRR.
- Los gastos manuales con factura fuera de FinOps no se atribuyen automáticamente a un contrato.
- El módulo está limitado a owner, no a todos los administradores ni clientes.

## No fusionar a producción antes de
1. PR #408 y #412 certificados e integrados en orden.
2. Preview fase 3 READY en SHA final, pruebas nuevas PASS, TypeScript/build PASS.
3. E2E owner y no-owner con sesiones reales, notas, transiciones, concurrencia de metas y no doble cargo.
4. Revisión de permisos y correcta migración productiva del nuevo esquema.
5. Confirmación de que la UI no suma pagos Stripe ni produce cobros.
