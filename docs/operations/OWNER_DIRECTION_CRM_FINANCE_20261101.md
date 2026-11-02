# Garciloga — Dirección CRM + Finanzas (fase inicial)
Fecha: 2026-11-01. Rama: `feat/owner-direction-crm-finance-20261101`.

## Objetivo
Dar al propietario un panel seguro de dirección con métricas verificables y una señal inequívoca al adjuntar factura y registrar gasto.

## Entregado en esta fase
- `/admin/direccion`: acceso solo si `requireAdmin(user.id).role === 'owner'`. Sin acceso para roles de empresa, staff, soporte o usuarios finales.
- Enlace exclusivo del owner en `/admin`.
- Embudo CRM de lectura, oportunidades activas, pronóstico ponderado en MXN y seguimientos vencidos.
- Finanzas: ingresos, gastos y diferencia del libro confirmado para el mes de Ciudad de México (solo importes netos registrados, nunca caja/banco).
- Estado de última conciliación Stripe, solo informativo. No hay pagos nuevos, cambios de planes ni escrituras.
- Calidad de información: si CRM/Finanzas está desactivado, falla la consulta o se supera el límite, el panel no publica totales falsamente definitivos.
- Registro de gasto con factura: tras RPC confirmada, se lee nuevamente el movimiento y la vinculación SHA-256 del comprobante antes de mostrar éxito.
- Resultado `verified` navega al movimiento exacto de `/internal/finance?month=...#entry-...`. Si la verificación queda incierta, se conserva el registro y se muestra `check` sin aconsejar repetir el cargo.
- Pruebas `tests/owner-direction.test.mjs`: separación forecast/contabilidad, acceso privado, manejo de datos parciales y contrato de readback.

## No afirmar todavía
- No calcula MRR/ARR auditados: requiere Stripe Billing y definiciones de estados de suscripción, promociones y refund.
- Los importes netos del libro no son efectivo en bancos ni flujo de caja.
- No hay conexión aún entre cada cuenta CRM, cada factura, cada suscripción y cada asiento.
- No es certificación de la antigua carga fallida ni reemplaza la contabilidad fiscal.
- Sin E2E autenticado ni evidencia del despliegue, esto sigue siendo trabajo de rama y PR.

## Verificación antes de integrar
1. `node --experimental-strip-types --test tests/owner-direction.test.mjs`
2. `node --test tests/finance-invoice-expense.test.mjs`
3. `npm run typecheck` y compilación `npm run build`
4. QA autenticado propietario: ver panel, filtrar etapas CRM, revisar totales contra libro real y comprobar aislamiento de perfiles no owner.
5. QA en Supabase QA (no producción): factura nueva PDF y XML simple, RPC → registro → comprobante → redirección al mes y enlace exacto. Simular fallo de lectura posterior al commit: mostrar `check` y evitar duplicado. Verificar permisos y Storage.
6. Conciliación Stripe en modo lectura y revisión de alertas sin alterar cargos reales.
7. No fusionar/desplegar hasta PASS de pruebas y revisión de permisos. Registrar commit SHA y URL de preview.

## Siguiente desarrollo
- CRM: ficha 360°, notas, reuniones, Kanban operativo, propuestas con aprobaciones y pipeline comercial.
- Finanzas: presupuesto por proveedor, análisis unitario de margen, FX documentado, flujo de caja conciliado, MRR/ARR real desde suscripciones.
- Enlace CRM → organización → contrato → suscripción → factura → pago registrado, con reconciliación idempotente.
- Alertas owner y Nara para Dirección únicamente con datos autorizados, sin escritura autónoma.
