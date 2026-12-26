# Enterprise Modular — Entrega de licencias autenticada

Fecha: 2026-11-06. Estado: integración técnica protegida. **No autoriza cobros reales**.

## Implementación
- Siete SKUs Stripe Live registrados con catálogo de permisos por SKU. Todos se crean `certified=false` y `entitlement_keys=[]`; no se concede ninguna función ficticia.
- `enterprise_live_apply_paid_license`: función atómica e idempotente solo service_role que exige recibo `invoice.paid` validado, pedido coincidente, precio aprobado, periodo vigente, empresa externa y derechos certificables por el propietario real de Garciloga.
- `enterprise_live_revoke_license`: revocación acotada al pedido y suscripción que coincidan, con protección frente a eventos anteriores.
- `enterprise_live_license_grants` y `enterprise_live_license_seats`: derechos renovables separados de suscripciones heredadas, RLS, vencimiento automático y máximo de empleados por precio pagado.
- `codezero_private.org_module_access` conserva los contratos previos y la exención de Garciloga; agrega acceso Enterprise únicamente si el usuario pertenece a esa empresa, tiene asiento asignado, está pagado, activo y vigente.
- UI privada en `/teams/[organizationId]/enterprise-licenses` para que administradores asignen y retiren asientos. La función SQL verifica permisos, pertenencia empresarial y límite.
- `/api/commercial/entitlements` reconcilia los permisos heredados y Enterprise sin duplicar fuentes.

## Verificaciones
- Migración de licencias instalada en Supabase QA. Las 7 tarifas están sin certificar, 0 concesiones, 0 empleados asignados.
- En una transacción QA revertida se verificó: recibo pagado sintetizado, activación de derecho provisional, denegación sin asiento, asignación como administrador, acceso concedido y revocación que quita inmediatamente el acceso.
- La certificación sintética se revirtió. No se activó ningún derecho real.
- Requiere todavía certificar el inventario de los seis módulos comerciales, aprobar la combinación de cada plan y verificar el circuito Stripe Live end-to-end.
- No se habilita la bandera de Stripe Live, ni producto/Prices reales, hasta completar los derechos disponibles.

## Pendiente crítico
Los planes incluyen funciones no comercialmente conciliadas: Harkat Commercial para terceros, Finance Pro multiempresa, Nara Copilot para clientes y partes de Prisma/Workforce/Talent. El motor marca `readyToSell=false`. El creador del Checkout no debe permitir ventas que no pueda entregar.
