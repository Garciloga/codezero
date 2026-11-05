# Garciloga Time Off — alcance comercial sin nómina

**Decisión de producto 2026-11-05: Garciloga NO ofrece nómina por ahora.**

## Dentro del módulo
Vacaciones, permisos, incapacidades, ausencias, solicitudes por horas según la política, saldos auditables, devengos, feriados, turnos, aprobación del supervisor y RR. HH. y conciliación no monetaria de asistencia.

## Excluido del producto
Nómina, pagos a empleados, deducciones, impuestos, exportación salarial, proveedores externos y paneles de mapeo de conceptos salariales.

Se retiró el panel de nómina de Asistencia / Ausencias / Administración, incluyendo su consulta a la API. Los diez endpoints de la rama /api/v1/leave/payroll/ están inhabilitados: todos devuelven 404 MODULE_NOT_OFFERED. El código y SQL históricos se conservan como trabajo dormante en el PR, NO como oferta activa.

Antes de fusionar PR #584 se deberá reconciliar su alcance: contiene migraciones históricas de nómina aplicadas sólo a QA. Se debe revisar si se separan de la candidata de producción; NO se debe trasladar un módulo de nómina por accidente.

## Reasignación auditada de aprobaciones de ausencias
En caso de cambio de jefe directo:
- Sólo RR. HH. admin/owner activo puede registrar el cambio.
- El supervisor destino se obtiene exclusivamente del organigrama vigente de la misma empresa; el navegador no puede elegir un ID arbitrario.
- El supervisor anterior deja de ver la solicitud pendiente; el nuevo no puede aprobar hasta que RR. HH. registre el reenvío.
- El historial conserva actor original y nuevo, motivo, autor y clave idempotente, sin alterar el paso de aprobación inicial.
- No concede automáticamente un permiso ni modifica el saldo.
- Rechaza supervisor inactivo, identidad de otra empresa, autoaprobación, solicitudes no pendientes y duplicados.
- RR. HH. dispone de una bandeja de discrepancias y botón para reparar cada solicitud.

## QA
Migraciones 940–942 aplicadas únicamente a Supabase QA; acumulado 43 migraciones del PR de Time Off.
Pruebas SQL con BEGIN/ROLLBACK: leave_manager_reassignment_audit.sql y leave_manager_reassignment_multiple_changes.sql PASS. Regresiones leave_partial_intervals.sql, leave_interior_split_shift.sql y leave_mx_anniversary_catchup.sql PASS.
Tests de contrato Node escritos pero no certificados: leave-manager-reassignment-contract.test.mjs, leave-no-payroll-offering-contract.test.mjs.
RLS de eventos cerrada a navegador; service_role usa procedimientos autorizados.
Todavía faltan compilación Next.js, TypeScript, sesiones reales y preview segura. E2E no es bloqueo automático. PR DRAFT sin fusión ni producción.

## Siguientes prioridades, sin nómina
1. Administrar festivos por país, región y sucursal con pruebas de cómputo.
2. Notificaciones de solicitudes, aprobaciones, rechazos y reasignaciones.
3. Delegados temporales con vencimiento de aprobación.
4. Conciliación por cambio posterior de turnos sin alterar decisiones históricas.
5. Compilación, revisión multiempresa y despliegue seguro del módulo.
