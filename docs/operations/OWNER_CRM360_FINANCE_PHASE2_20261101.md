# Garciloga — CRM 360 y Finanzas de Dirección · fase 2 (2026-11-01)

Rama: `feat/owner-crm360-finance-planning-20261101`
Base: `feat/owner-direction-crm-finance-20261101` (PR #408).

## Cambios
- Ficha privada en `/admin/direccion/clientes/[accountId]`, solo propietario, con verificación de usuario autenticado y bloqueo de sesiones de soporte.
- Muestra los contactos existentes, etapas, valor comercial estimado, próximos pasos, historial CRM, alertas y relación con organización/contrato si existe.
- Enlaza desde el tablero CRM y los seguimientos de Dirección. No modifica registros ni duplica datos.
- Panel de compromisos `/admin/direccion/finanzas`: obligaciones pendientes, vencidas y próximas; proyecciones 30/60/90 y renovaciones de FinOps; vista separada por fuente y sin doble sumatoria.
- Conversión de importes decimales de PostgreSQL para cálculos; advertencias cuando hay contratos por consumo, FX incompleto o sin fecha.
- Protecciones: servidor de propietario activo, session de soporte bloqueada, límites explícitos (500/100 registros), datos parciales ocultos, no hay escrituras.
- Suite fase 2 en `tests/owner-phase2.test.mjs`, incluida en `prebuild`.

## No resuelto todavía
- Propuestas comerciales con aprobación y precios exactos.
- Seguimientos editables desde ficha, contactos múltiples editables, calendario y correos.
- Presupuestos por proveedor/categoría y análisis de costos unitarios.
- Conciliación bancaria y MRR/ARR obtenidos de Stripe Billing.
- E2E autenticado real y pruebas de privacidad multiusuario.

## Límites de indicadores
- `cashPlanning` suma saldos pendientes sobre obligaciones existentes, no es flujo de bancos.
- `finopsSummary` estima recurrencia de contratos activos, sin convertirlos en obligaciones nuevas.
- Un contrato FinOps puede producir una obligación: **no sumar ambas fuentes**.
- Los importes de un prospecto no constituyen ingresos cobrados.
- Ninguna vista produce cargos, modificaciones de suscripciones ni movimientos contables.

## Validación requerida
1. Prebuild: `node --experimental-strip-types --test tests/owner-direction.test.mjs tests/owner-phase2.test.mjs`.
2. Vercel Preview en READY + compilación TypeScript, evidencia del SHA.
3. QA autenticada: usuario owner ve fichas y Finanzas, admin general y usuarios de empresas no; soporte impersonado bloqueado.
4. QA reconciliar montos con libros y contratos, casos sin datos, y límites de paginación.
5. Mantener PR DRAFT y no fusionar a producción antes de aprobación técnica.
