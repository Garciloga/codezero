# Time Off × Nómina — contrato de preparación V1

Estado: **desarrollo en rama / Supabase QA**, sin despliegue a clientes.

## Objetivo
Crear un traspaso auditable de evidencia de presencia y permisos aprobados para RR. HH. y nómina. **Esto no autoriza, crea ni ejecuta pagos.**

## Flujo
1. Administrador genera un comprobante inmutable en leave_shift_reconciliation_runs.
2. RR. HH. decide VALIDATE_EVIDENCE (sólo para turno COVERED sin huecos, solapamientos ni descanso indeterminado), o RETURN_FOR_CORRECTION (razón obligatoria).
3. PostgreSQL verifica tenant, HR admin activo, que el actor no sea el empleado, que las fuentes no hayan cambiado y que el comprobante sea el más reciente por secuencia de captura.
4. Una validación crea exactamente un borrador append-only en leave_payroll_handoff_drafts, sin importes; una devolución no genera borradores.
5. Al consultarlo, se comprueba nuevamente el estado de las fuentes, si existe un comprobante nuevo y si los periodos de nómina están LOCKED/EXPORTED o las tarjetas ya están APPROVED.

## APIs
**POST /api/v1/leave/reconciliation/review**
- Body: organizationId, reconciliationId, decision, reason (6–2000 caracteres), idempotencyKey (UUID).
- Sólo para admin autenticado de esa empresa; registra una decisión inmutable por comprobante.
- Validar evidencia NO equivale a aprobar nómina.

**GET /api/v1/leave/payroll/handoff?organizationId=uuid**
- Devuelve draftOnly=true y payrollAuthorized=false.
- amountCents=null, deductionsCents=null, payableMinutes=null.
- Cada candidato incluye: id, employeeId, shiftId, reconciliationId, evidenceHash, scheduledMinutes, approvedLeaveMinutes, presenceMinutes, createdAt, handoffStatus.
- handoffStatus: READY_FOR_MANUAL_MAPPING, SUPERSEDED, STALE_SOURCE, PAYROLL_PERIOD_LOCKED.
- No hay endpoint de pago, descuentos ni exportación pagable.

## Datos que todavía NO equivalen a nómina
Los minutos de presencia no son necesariamente minutos pagables. No se calculan salarios, primas, descansos, horas extras, ISR, IMSS, deducciones ni monedas. Tampoco se decide elegibilidad legal para prestaciones. Un adaptador futuro tendrá que usar la fuente oficial de nómina, no estimaciones derivadas de Clock-in.

## Seguridad
- Tablas RLS y append-only. Anon y usuarios autenticados no pueden leer ni escribir directamente los comprobantes ni decisiones de HR.
- Sólo el backend con rol autorizado puede llamar a RPC privilegiadas. SECURITY DEFINER tiene search_path vacío y validaciones internas de tenant y rol.
- Autoaprobación, aprobación de versiones obsoletas, cambios posteriores en fichajes, nómina cerrada o tarjetas ya aprobadas quedan bloqueadas.
- El sistema no modifica fichajes originales ni inserta/actualiza timecards o pagos.
- Pruebas SQL transaccionales reproducibles en supabase/tests/leave_hr_review_payroll_handoff.sql; ROLLBACK obligatorio.

## Pendiente para el lanzamiento
- Build Next.js, typecheck, tests Node y QA con sesiones reales por rol/empresa.
- Proveedor de nómina, mapeo de empleados y conceptos, validación jurídica/fiscal por país.
- Autorización de pago independiente, gestión de lotes y protección contra exportaciones duplicadas.
- La cobertura completa de E2E se programa en laboratorio QA; no es un bloqueo automático.
- PR #584 sigue en borrador. SQL sólo en Supabase QA.
