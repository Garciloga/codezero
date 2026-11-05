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

## Desarrollo de operación Time Off — festivos, avisos, delegación y turnos (QA 943–951)

Se completaron **nueve migraciones incrementales** de la rama, 20261109094300–20261109095100. Acumulado del PR: **52 migraciones aplicadas a Supabase QA**. Esta cifra es del PR histórico y no implica que las migraciones antiguas de nómina deban ir a producción.

### Calendarios regionales con auditoría
El administrador puede consultar o publicar listas de festivos por país y región (p. ej. MX, MX-CMX), con revisión secuencial e historial append-only. Se rechazan fechas imposibles, días repetidos, actores ajenos y calendario duplicado por región. El cálculo de nuevas solicitudes usa la fuente regional publicada. La publicación **no reescribe solicitudes aprobadas**; la auditoría documenta las versiones. Endpoint GET/POST /api/v1/leave/holidays. UI en Ausencias → Administración.

### Notificaciones internas
Se utiliza el buzón existente business_ops_notifications, no una cola nueva ni un proveedor de correos:
- Aviso al responsable cuando llega una solicitud a su etapa de revisión.
- Aviso al empleado cuando la ausencia se aprueba, rechaza o avanza de etapa.
- Avisos al supervisor y empleado por reasignación; al responsable de RR. HH. por cambios de turno.
- Idempotencia del buzón por receptor/tipo/solicitud/día. Nunca se incluyen motivos privados o certificados.
- No se activan correos ni push automáticamente; deben verificarse sus preferencias y flujo de entrega de forma separada.
La ejecución de triggers se ordenó para avisar **después** de crear el paso inicial.

### Delegación temporal para responsables
- Solo delega la etapa DIRECT_MANAGER; nunca HR_ADMIN.
- El titular o RR. HH. crea la delegación para otro responsable activo de su misma empresa, con inicio/fin explícitos y máximo 45 días.
- El delegado solamente puede actuar mientras la relación supervisor/empleado del organigrama siga vigente, la delegación esté dentro del periodo y no haya sido revocada.
- Revocación append-only, idempotencia y rechazo de delegación solapada.
- La bandeja de solicitudes y la función de aprobación verifican ambas el derecho efectivo del delegado en tiempo real.
- Endpoints /api/v1/leave/delegations y /api/v1/leave/delegations/revoke, interfaz en Ausencias → Liderazgo.

### Cambios de turno posteriores a permisos aprobados
- Se conserva intacto el bloqueo LEAVE_PARTIAL_SHIFT_LOCKED para permisos parciales ya aprobados.
- RR. HH. registra una **propuesta**, no una edición directa, con turno original, turno propuesto, motivo, autor e identificador SHA-256; puede revisar o escalar el caso.
- Los cambios de horario que sí son permitidos por las reglas previas también se detectan y alertan.
- Nunca se reescriben automáticamente libros mayores, días/horas aprobados ni fichajes.
- Los turnos nocturnos se comparan según fecha local del empleado.
- Endpoints /api/v1/leave/shift-changes y /eligible; panel Ausencias → Administración.
- El ajuste efectivo de un turno bloqueado sigue pendiente de un procedimiento separado con nueva validación del efecto sobre el permiso y saldo; **una revisión administrativa no desbloquea la edición**.

### Verificación y pendientes
En Supabase QA se ejecutaron **9 regresiones SQL con BEGIN/ROLLBACK: 9 PASS**:
leave_regional_holiday_calendars, leave_inapp_approval_notifications, leave_temporary_manager_delegation, leave_shift_change_audit, leave_shift_change_applied_review, leave_manager_reassignment_multiple_changes, leave_partial_intervals, leave_future_maturity_conversion y leave_mx_anniversary_catchup.

Revisiones de base de datos: cero fixtures, avisos o exportaciones pagables residuales; RPC privilegiadas inaccesibles directamente a authenticated; inserts directos por service_role denegados donde corresponde; índices FK cubiertos. Nuevos tests estáticos para Node escritos pero aún no ejecutados en un build de la aplicación: tests/leave-timeoff-operational-contract.test.mjs.

**No se ha fusionado el PR ni desplegado estos cambios a producción.** Pendientes: Next.js build, typecheck, Node tests, usuarios reales autenticados en QA, canal de correo/push si se decide habilitarlo, procedimiento de ajuste efectivo de turnos bloqueados, y separación del alcance histórico de nómina antes de un release.
