# Garciloga · Time Off Enterprise — arquitectura e integración

Estado: PR #584 en borrador. Ocho migraciones verificadas en Supabase QA; ningún cambio en producción. Evidencia: docs/qa/TIME_OFF_LEDGER_QA_20261105.md.

## Persistencia
- La migración base preserva tablas, columnas, enums e índices del DDL proporcionado: holiday_calendars, time_off_policies, employee_accrual_buckets, leave_requests y leave_ledger_entries.
- Los cuatro acumuladores en employee_accrual_buckets tienen CHECK = 0. Todo saldo procede únicamente de sumar leave_ledger_entries.
- El libro mayor es inmutable: triggers impiden UPDATE, DELETE y TRUNCATE, incluso a service_role.
- leave_journals + leave_journal_postings implementan asientos de doble entrada con suma cero verificada al commit.
- Una bolsa técnica __SYSTEM_CLEARING__ conserva cuentas contraparte sin alterar el DDL original.
- FKs compuestas y RLS preservan el aislamiento entre empresas; SQL con procedimientos transaccionales e idempotencia.

## Motor e integración
- Net leave: turnos tt_shifts_scheduled, zona local, festivos regionales, medio día, horas, turnos nocturnos.
- FIFO: expira primero, perpetuos al final. Proyección futura de devengos y vencimientos; la proyección no altera saldos actuales.
- Flujo transaccional de reservas y aprobaciones, rechazos, cancelaciones y devoluciones.
- Triggers marcan ON_LEAVE al aprobar y al programar nuevos turnos; clock-in protegido tanto en API como al insertar sesión.
- La pantalla responsive /asistencia/ausencias está conectada desde Asistencia para consulta de saldo, simulación y solicitudes.
- APIs: GET/POST /api/v1/leave/policies; GET /balance; POST /preview; GET/POST /requests; GET /team-requests; POST /requests/[id]/decision; POST /grants.

## Restricciones pendientes — no afirmar disponibilidad comercial
1. Proyección futura es solo preview: los devengos no madurados no pueden reservarse aún.
2. Faltan cadena de aprobación multinivel, delegados, cobertura por departamento/rol y requisitos de archivos.
3. Sin cálculo certificado IMSS, elegibilidad FMLA, reglas UE por país ni exportación integrada a nómina.
4. Falta worker automático de devengos, expiración y reconciliación de cambios de horarios posteriores.
5. Requiere seguridad de permisos parciales y conflictos de incapacidad y permisos horarios.
6. SQL en PostgreSQL QA: pruebas transaccionales básicas PASS (grant, FIFO/hold, approval/refund, IMSS clock-in block, vacaciones/holiday, expiry, FK e inmutabilidad). Faltan typecheck, tests unitarios ejecutados y validaciones API autenticadas por rol.
7. GitHub CI volvió a fallar antes de registrar pasos de ejecución; no hay evidencia de PASS de test ni build.

E2E es asesoría posterior según la política del repositorio, pero no sustituye validación de migraciones y controles de seguridad.