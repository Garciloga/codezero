# Garciloga · Time Off Enterprise — evidencia QA 2026-11-05

**Entorno:** proyecto Supabase `garciloga-qa` (PostgreSQL 17.11). **Producción:** no modificada.
**Rama:** feat/time-off-immutable-ledger-20261105; **PR:** #584 (draft).

## Migraciones aplicadas correctamente en QA (8)
1. `20261109090000_leave_pto_requested_schema.sql` — DDL base exacto solicitado.
2. `20261109090100_leave_pto_ledger_security_attendance.sql` — RLS, FKs, journals dobles, inmutabilidad, turnos.
3. `20261109090200_leave_pto_transactions.sql` — solicitudes, holds, aprobaciones, reversos.
4. `20261109090300_leave_pto_accrual_expiration.sql` — devengos y vencimientos.
5. `20261109090400_leave_pto_expiration_qa_fix.sql` — corrige colisión alias/variable PL/pgSQL detectada por QA.
6. `20261109090500_leave_pto_qa_indexes.sql` — índices para todas las claves foráneas advertidas.
7. `20261109090600_leave_pto_excluded_days_attendance.sql` — los días festivos/descansos excluidos no bloquean fichajes ni turnos.
8. `20261109090700_leave_pto_partial_approval_guard.sql` — protección contra aprobar medios días como turnos completos.

## Pruebas SQL sobre PostgreSQL real
Se realizaron dentro de `BEGIN; DO $qa$...; ROLLBACK;`; después se verificó que no quedaran empleados, políticas ni apuntes de prueba.

| Caso | Resultado |
|---|---|
| Grant 10 → hold 3 → saldo 7 | PASS |
| Submit repetido con la misma idempotency key | PASS |
| Aprobar solicitud → turno ON_LEAVE → mantener saldo 7 | PASS |
| Cancelar una ausencia aprobada → devolver saldo 10 y turno SCHEDULED | PASS |
| UPDATE a leave_ledger_entries rechazado por trigger | PASS |
| Insertar bucket entre dos tenants rechazado por FK compuesta | PASS |
| Trigger diferido comprueba asientos contables al forzar SET CONSTRAINTS IMMEDIATE | PASS |
| Incapacidad IMSS aprobada bloquea CLOCK_IN en DB | PASS |
| Un turno nuevo creado dentro de incapacidad queda ON_LEAVE y se restaura al cancelar | PASS |
| Repetir grant idéntico no duplica saldo; intento de reescribirlo falla | PASS |
| Forfeit de bucket expirado → saldo 0, is_closed y segunda ejecución sin duplicados | PASS tras hotfix 904 |
| Festivo excluido entre fechas de licencia → turno disponible y CLOCK_IN permitido | PASS tras hotfix 906 |
| Hora/día parcial no aprobado como jornada completa | PASS tras guard 907 |

## Advisors
- Security: tablas de Leave reportadas como `rls_enabled_no_policy` a nivel INFO; es intencional porque no hay acceso SQL de usuario final. Las escrituras se autorizan por backend y se contabilizan con RPC service-role.
- Performance: se consultó `unindexed_foreign_keys`; luego de la migración 905, quedan **0** hallazgos de índices faltantes en objetos de Leave.
- Existen otras advertencias de asesoría en el resto del proyecto; no se atribuyen a este PR.

## Limitaciones y gates que siguen abiertos
- GitHub Actions CI/Security/Release falla al principio, sin pasos de ejecución; no hay prueba de build o typecheck PASS. Se necesita recuperar el ejecutor CI o validación local equivalente.
- UI / APIs todavía no se han probado mediante un despliegue preview conectado específicamente a Supabase QA. No usar un preview apuntando a otra base.
- Solicitudes por horas y medio día tienen cálculo de previsualización, pero no se pueden aprobar ni reservar hasta resolver intervalos parciales de asistencia; guard de BD evita inconsistencias.
- Devengos futuros solo son proyección; las solicitudes que requieran saldo todavía no madurado no se reservan.
- Pendiente la cadena real de aprobadores por equipo y RR. HH., cobertura de roles, blackout, archivos, trabajadores sin programación anticipada.
- Pendientes elegibilidad/subsidios IMSS, FMLA, UE por país, exportación nómina y conciliación retroactiva.
- E2E no bloquea automáticamente el deploy por la política del repositorio; aislamiento, migraciones y compilación sí deben verificarse.

**Decisión QA:** migraciones estructurales y flujo transaccional básicos verificados; PR permanece draft. No hacer merge ni publicar Time Off a clientes todavía.
## Ampliación QA — segundo ciclo (2026-11-05)
- Nuevas migraciones efectivamente aplicadas a `garciloga-qa`: 908 política de permisos y restricciones; 909 asignación explícita/auditada; 910 devengo anual LFT por aniversario; 911 congelación de configuración histórica; 912 protección de lotes FIFO para fechas futuras.
- **PASS:** aviso mínimo y extendido, periodos blackout, máximo de días netos, adjuntos al aprobar y reversión de aprobaciones incompletas.
- **PASS:** solicitud sin política asignada denegada; asignación válida aceptada; asignación superpuesta denegada; finalización auditada.
- **PASS:** devengo de 12 días por primer aniversario LFT, ejecución repetida sin duplicación, sin caducidad automática de la prestación estatutaria.
- **PASS:** rechazar mutación de política usada en asignaciones o saldos; permitir renombrar/desactivar; rechazar nuevas aprobaciones con política desactivada y permitir cancelar las anteriores.
- **PASS:** lote válido hoy pero vencido antes de inicio de vacaciones no se puede reservar; lote vigente en inicio sí se reserva.
- **PASS:** verificación posterior dejó cero registros residuales en Leave (políticas, solicitudes, movimientos, journals y asignaciones). Todas las pruebas se ejecutaron en transacciones revertidas.
- Seguridad: roles `anon` y `authenticated` no pueden ejecutar directamente funciones de concesión/adscripción; tampoco existe INSERT directo del libro mayor por `service_role`.
- El asesor de rendimiento devolvió un error de permisos durante esta ampliación; el resultado anterior sobre índices corresponde a la migración 905. No se afirma una nueva auditoría de rendimiento.
- CI, compilación Next.js, typecheck y UI autenticada **siguen sin evidencia de éxito**; mantener PR draft sin merge/despliegue.

## Ampliación QA — Etapa de aprobación, cancelación y cobertura

Entorno: garciloga-qa; migraciones adicionales 913–917 aplicadas correctamente. Total del módulo: **18 migraciones**.

| Escenario (PostgreSQL, transacciones con ROLLBACK) | Resultado |
|---|---|
| Cadena real `reports_to`: supervisor directo → RR. HH. para vacaciones largas | PASS |
| Un supervisor ajeno no puede aprobar | PASS |
| RR. HH. no puede saltarse la etapa del responsable directo | PASS |
| Aprobación de manager no consume el saldo ni marca la ausencia como definitiva; activa RR. HH. | PASS |
| Aprobar dos veces con misma clave no duplica el evento | PASS |
| Segunda aprobación finaliza y mantiene el balance contable correcto | PASS |
| Rechazo de responsable devuelve reserva y registra auditoría inmutable | PASS |
| Sin supervisor válido se encamina a RR. HH.; otro supervisor queda bloqueado | PASS |
| Autocancelación futura devuelve saldo; repetición es idempotente | PASS |
| Cancelar solicitud aprobada con licencia iniciada se rechaza y exige conciliación | PASS |
| Cambio de responsable revoca autorización del antiguo supervisor | PASS |
| Nuevo supervisor no puede usurpar la etapa asignada sin nueva solicitud | PASS |
| Advertencia de cobertura departamental eleva solicitud corta a RR. HH. | PASS |
| Autorización final de RR. HH. tras warning de cobertura | PASS |

Controles SQL adicionales: `anon` y `authenticated` no pueden ejecutar la aprobación ni cancelación directamente; `service_role` puede invocar las nuevas funciones, pero ya no puede ejecutar `leave_decide_request` directamente. Se verificó nuevamente que Leave Requests, Ledger, Journals, Steps, Events, Policies y fixtures QA permanecen en **0 registros** después de revertir las pruebas.

### Alcance y pendientes
- La alerta de cobertura es **departamental y requiere revisión de RR. HH.**, no es un rechazo automático ni sustituye la evaluación de puestos/turnos críticos.
- Si cambia el supervisor después de enviar la solicitud, actualmente se exige cancelar y reenviar para reconstruir la cadena; reasignación auditada aún pendiente.
- La separación de aprobación y cancelación ya está en rutas API y en interfaz. Falta comprobar autenticación de extremo a extremo en un build desplegado.
- Siguen pendientes solicitudes basadas en devengos no adquiridos, permisos por intervalos horarios, nómina/IMSS/FMLA/UE, compilación y QA de interfaz.
- E2E no es bloqueo automático, pero esto no acredita compilación ni aptitud para producción.

## QA adicional — Ausencias parciales y cobertura horaria

**Entorno:** garciloga-qa, sin cambios a producción. Migraciones 918–920 aprobadas; total del módulo: 21 migraciones aplicadas.

### PostgreSQL QA (pruebas dentro de BEGIN/ROLLBACK)

| Escenario | Resultado |
|---|---|
| Medio día 09:00–13:00: reserva 0.5, aprobación y turno conservado como SCHEDULED | PASS |
| Clock-in 10:00 dentro del medio día: bloqueo en tt_work_sessions | PASS |
| Clock-in 14:00 fuera de la ausencia: permitido por control de licencia | PASS |
| Punch CLOCK_IN aceptado 11:00 dentro de licencia: bloqueo en tt_time_punches_raw | PASS |
| Dos horas de un turno de ocho (desde el inicio): descuento 0.25 días | PASS |
| Reintento de solicitud parcial por misma clave: no duplica movimientos | PASS |
| Cancelar una licencia parcial futura: reembolso de saldo en ledger | PASS |
| Intervalo horario en el interior de turno: rechazo hasta conciliación de sesiones partidas | PASS |
| Turno con descanso de ubicación desconocida: rechazo de aprobación parcial | PASS |
| Permiso horario equivalente a toda la jornada: exige FULL_DAY | PASS |
| Editar estado de turno con ausencia parcial aprobada: bloqueado | PASS |

**Regresión reproducible:** `supabase/tests/leave_partial_intervals.sql` (ROLLBACK obligatorio).
**Pruebas de motor preparadas, sin ejecución acreditada:** `tests/leave-intervals.test.mjs` (incluye DST), pruebas adicionales en `tests/time-tracking-engine.test.mjs` para no penalizar entradas AM/PM aprobadas.

### Integración de asistencia y límites
- El status `ON_LEAVE` sigue reservado para turnos completos. Una fracción aprobada se guarda como intervalo inmutable y mantiene el turno programado.
- Se añadieron controles en el endpoint CLOCK_IN, trigger de sesión y trigger de fichajes aceptados; usan marca de tiempo UTC real, inclusive al inicio y exclusiva al final.
- El motor de cálculo y el endpoint shift-status consumen los intervalos aprobados para no crear automáticamente tardanzas o salidas anticipadas falsas en tramos anclados a inicio/fin.
- Restricción deliberada: una sola fecha y turno, sin comidas de posición desconocida; permisos por horas únicamente al inicio o al final, no intervalos internos ni turnos completos disfrazados de fracción.
- Todavía falta compilación Next.js y validación de recorridos reales; no se declara paridad certificada de nómina ni ausencia multi-sesión.

### Seguridad y limpieza
- `authenticated` no tiene SELECT sobre leave_request_intervals ni EXECUTE sobre el procedimiento privilegiado.
- `service_role` no tiene INSERT directo sobre leave_request_intervals; sí puede ejecutar RPC validada.
- Verificación final de limpieza: cero solicitudes, saldos, intervalos y empleados temporales tras ROLLBACK.

## QA · Conciliación de sesiones partidas e intervalos interiores (2026-11-05)

**Migraciones 921–922:** ambas aplicadas a Supabase QA. Acumulado del módulo: **23 migraciones**, no desplegadas en producción.

| Prueba PostgreSQL real, con BEGIN/ROLLBACK | Resultado |
|---|---|
| Solicitar y aprobar PTO horario interior 11:00–13:00 sobre turno 09:00–17:00 | PASS |
| Conservar turno como SCHEDULED tras aprobación de ausencia interior | PASS |
| Rechazar CLOCK_IN 12:00 dentro del intervalo aprobado | PASS |
| Permitir dos sesiones cerradas separadas (09:00–11:00 y 13:00–17:00) | PASS |
| Rechazar aprobación de PTO que se superpone a sesión de trabajo previamente registrada | PASS |
| Mantener solicitud en estado pendiente si falla aprobación por conflicto con trabajo | PASS |
| Repetir regresión de permisos parciales/horarios, devolución de saldos y guardias de descansos | PASS |
| Confirmar 0 solicitudes, lotes, intervalos, journal, eventos y fixtures persistidos tras rollback | PASS |
| Acceso browser a intervalos y procedimiento privilegiado | DENEGADO, esperado |

**Script reproducible:** `supabase/tests/leave_interior_split_shift.sql`; regresión actualizada `supabase/tests/leave_partial_intervals.sql`.

### Motor y API — implementación en código, sin certificación de build
- `lib/time-tracking/leave-reconciliation.ts`: unión de sesiones, resta exacta de ausencias autorizadas, ventanas de trabajo faltantes, solapamientos y duplicados, medidas en minutos reales UTC y cambios de horario DST.
- `GET /api/v1/leave/reconciliation?organizationId=...&shiftId=...`: solo empleado, HR admin o responsable directo vigente; lectura sin cambios a fichajes, nómina o saldos.
- Endpoint de estado de turno reutiliza la conciliación cuando hay permisos parciales.
- Cálculo de Time Tracking evita marcar falsa llegada tarde/salida anticipada en sesiones antes/después de un permiso interior; conserva horas trabajadas reales.
- `LEAVE_WORK_OVERLAP` y `LEAVE_SPLIT_SHIFT_REVIEW`: nuevas excepciones del motor que exigen revisión de RR. HH. e impiden aprobación automática de tarjetas de sesiones partidas. No se descuenta salario ni se inventan minutos laborados.
- Pruebas unitarias añadidas: `tests/leave-shift-reconciliation.test.mjs`; ampliación de `tests/time-tracking-engine.test.mjs`; no se declara PASS de Node o build.

### Limitaciones de este corte
- La conciliación cruzada es de solo lectura y las tarjetas de sesiones partidas siguen marcadas para revisión. No se fusionan automáticamente tarjetas ni se reajusta nómina cerrada.
- El endpoint exige turnos programados y no presume posiciones de descanso desconocidas.
- Faltan E2E autenticadas, build/typecheck y pruebas de integración frontend contra QA; GitHub Actions sigue sin ejecutar pasos útiles.
- Próximo frente: conciliación automática idempotente por turno con verificación de reglas de pago, y reservas respaldadas por devengos futuros aún no adquiridos.

## QA nueva etapa — Conciliación auditable y futuras vacaciones (2026-11-05)

**Supabase QA:** 28 migraciones Leave aplicadas correctamente (`20261109090000`–`20261109092700`). Ninguna aplicada en producción.

### Comprobantes de conciliación (migración 923)
- Tabla `leave_shift_reconciliation_runs` append-only, por tenant, turno y huella de datos fuente; sólo administradores de empresa pueden generar comprobantes.
- Se guarda presencia de sesiones, ventanas de permisos aprobados, tiempos sin cobertura y solapamientos. Son **evidencias de presencia**, NO minutos de trabajo a pagar.
- Procedimiento `leave_capture_shift_reconciliation` idempotente: misma fuente devuelve mismo comprobante; nueva fuente crea nueva versión, sin modificar anteriores.
- QA SQL PASS: turno 480 minutos documentado, replay idempotente, mutación rechazada por trigger, nueva sesión solapada dispara `REQUIRES_REVIEW` y segunda versión inmutable.
- QA reproducible: `supabase/tests/leave_shift_evidence_capture.sql`. Historial y captura a través de `/api/v1/leave/reconciliation/capture`; el panel de RR. HH. consulta turnos asociados a permisos parciales.
- **No se modifican tarjetas de nómina ni fichajes al generar un comprobante.** El cierre económico de sesiones partidas sigue pendiente de validación legal/contable.

### Compromisos proyectados LFT (migraciones 924–925)
- Tabla `leave_future_reservations` con intención no devengada y eventos inmutables. **No equivale a un saldo contable ni a una ausencia aprobada.**
- Por ahora sólo permite vacaciones estatutarias `MX_LFT`, modalidad `ANNUAL_ANNIVERSARY`, unidad `DAYS` y el **siguiente** aniversario.
- QA SQL PASS: mismo idempotency key no duplica, fechas superpuestas rechazadas, suma de futuros compromisos limitada al devengo legal del próximo aniversario, cancelación libera proyección y no altera libro mayor ni `leave_requests`.
- QA reproducible: `supabase/tests/leave_future_accrual_commitments.sql`.
- Conversión: después del aniversario y de la concesión real de saldo, la solicitud convencional vuelve a validar política, turnos, saldo y autorización. La función `leave_link_matured_future_reservation` la vincula mediante el mismo idempotency key; QA positivo y retry PASS, cancelación postconversión rechazada.
- QA reproducible: `supabase/tests/leave_future_maturity_conversion.sql`. La simulación de una fecha devengada se realiza **sólo dentro de la transacción de prueba revertida**, sin alterar reloj ni producción.
- UI: intención futura claramente separada de solicitudes aprobadas, opciones cancelar/convertir y avisos de que no es garantía de aprobación.

### Recuperación de devengos (migración 927)
- El devengo manual anual LFT admite ejecutar hasta **30 días después del aniversario** con fecha efectiva real del aniversario.
- Sólo administrador activo; exige que la asignación estuviera vigente ese día; no otorga créditos por ciclos anteriores a la ventana sin proceso de importación verificado.
- QA SQL PASS: aniversario 16 días atrás otorgó 12 días, segundo intento otorgó 0, actor no administrador rechazado, aniversarios antiguos o asignaciones posteriores al aniversario excluidos.
- QA reproducible: `supabase/tests/leave_mx_anniversary_catchup.sql`.

### Seguridad, rendimiento y limpieza
- Migración 926 creó seis índices para nuevas llaves foráneas multi-tenant. Reconsulta del asesor de rendimiento Supabase QA: **0** hallazgos de FK sin índice para las tablas nuevas de compromisos y conciliación.
- Asesor de seguridad: tablas nuevas reportan RLS sin policies a nivel INFO, de forma intencional para bloquear acceso SQL a `anon` y `authenticated`.
- Consultas de permisos: browser no puede leer directamente compromisos/comprobantes ni ejecutar RPC privilegiadas; `service_role` tampoco tiene INSERT directo, sólo RPC protegidas.
- Verificación final: **0** registros residuales de fixtures en solicitudes, compromisos futuros, eventos, conciliaciones, libro mayor y empleados QA.

### Pendientes críticos
- **Build Next.js, typecheck, pruebas Node y flujo autenticado de UI siguen sin evidencia de PASS.** No fusionar ni desplegar a clientes.
- No hay cron de conciliación/devengo activo; las capturas y recuperaciones requieren una acción autorizada de RR. HH.
- Conciliación usa ventanas de presencia, no sustituye validación de pausas, periodos de nómina, primas, salarios ni horas extras para un ajuste automático.
- El futuro sólo cubre LFT/primer aniversario próximo; otras jurisdicciones y reservas automáticas definitivas siguen fuera del alcance verificado.

## QA de autorización RR. HH. y preparación segura de nómina (2026-11-05)

**Migraciones 928–931** aplicadas en Supabase QA. Total del módulo: **32 migraciones**.

### Resultados de PostgreSQL QA — todas las pruebas con ROLLBACK

| Caso | Resultado |
|---|---|
| Comprobante de ausencia parcial cubierta: RR. HH. valida la evidencia | PASS |
| Validación genera un borrador no monetario para nómina, sin modificar tt_calculated_timecards | PASS |
| Reintento con igual clave no duplica autorización ni borrador | PASS |
| Decisión y borrador append-only: UPDATE bloqueado | PASS |
| Supervisor no autorizado intenta revisar | DENEGADO (PASS) |
| Administrador intenta revisar su propia asistencia | DENEGADO (PASS) |
| Turno con horas faltantes no puede pasar como validado | DENEGADO (PASS) |
| RR. HH. devuelve ese turno para corrección, sin generar borrador | PASS |
| Fichaje agregado luego de captura: la revisión falla por evidencia obsoleta | DENEGADO (PASS) |
| Dos capturas en la misma transacción: última versión identificada por capture_sequence | PASS |
| Borrador anteriormente preparado deja de estar READY cuando cambia fuente | PASS |
| Nuevo comprobante sustituye al anterior sin reescribir decisiones | PASS |
| Periodo LOCKED/EXPORTED bloquea preparación incluso sin period_id vinculado en sesiones | PASS |
| Comprobantes, decisiones, borradores, timecards y empleado de prueba tras ROLLBACK | 0 filas (PASS) |

Script reproducible: **supabase/tests/leave_hr_review_payroll_handoff.sql**.
Pruebas de contrato preparadas, no ejecutadas por Node: tests/leave-hr-review-contract.test.mjs.

### Separación de responsabilidades
- Sólo HR admin puede validar presencia o devolver el caso; el propio empleado no puede autorizarse.
- La preparación para nómina sólo conserva identificadores, huellas y ventanas de minutos. No calcula sueldo, descuentos ni minutos pagables.
- El endpoint GET /api/v1/leave/payroll/handoff vuelve a consultar frescura del comprobante, estado de tarjetas APPROVED y periodos LOCKED/EXPORTED.
- La interfaz admin incluye decisión, devolución, historial y bandeja de borradores; **no hay build ni prueba autenticada confirmada**.
- SQL de esta etapa sólo en garciloga-qa; producción no alterada.

Documento de contrato: **docs/workforce/LEAVE_PAYROLL_HANDOFF_V1.md**.

## QA · Paquetes documentales de Time Off para nómina (migraciones 932–934)

**Supabase QA: 35 migraciones aplicadas**. El PR permanece en borrador y producción no ha sido modificada.

| Verificación SQL con transacciones revertidas | Resultado |
|---|---|
| Paquete con manifiesto SHA-256 de un borrador validado, periodo OPEN y sucursal compatible | PASS |
| Reintento con misma clave idempotente: no duplica paquete | PASS |
| Segundo paquete con comprobante ya incluido en uno pendiente: denegado | PASS |
| Revisión por persona que preparó el paquete: denegada | PASS |
| Revisión por supervisor sin permisos administrativos: denegada | PASS |
| Revisión por otra persona administradora: permitida sin autorizar pagos | PASS |
| Devolución para corregir, historial inmutable y nueva emisión posterior | PASS |
| Comprobante de un paquete reconocido no puede empaquetarse otra vez | PASS |
| Dos paquetes creados en la misma transacción, orden monotónico por packet_sequence | PASS |
| Revisión independiente intenta reconocer un paquete con fichajes modificados: denegada | PASS |
| Tras un cambio posterior de fichajes, el paquete reconocido aparece STALE | PASS |
| Periodo de nómina con fechas incompatibles: denegado | PASS |
| Lectura desde otra empresa sin membresía: denegada | PASS |
| Intentos de modificar paquete o revisión inmutable: denegados | PASS |
| Creación de exportaciones pagables o tarjetas de nómina por el proceso | 0 (PASS) |

**Archivo reproducible:** supabase/tests/leave_payroll_evidence_packets.sql (BEGIN/ROLLBACK).

**Controles de seguridad examinados:** anon y authenticated no pueden ejecutar RPC privilegiadas, leer datos de paquete ni revisar directamente; service_role puede usar RPC validadas, pero no insertar paquetes por tablas. RLS habilitado sin policies directas; los avisos INFO rls_enabled_no_policy son intencionales. Se verificó limpieza de fixtures: 0 paquetes, 0 revisiones, 0 handoffs, 0 exportaciones y 0 tarjetas.

**Interfaz y API en rama:** POST/GET /api/v1/leave/payroll/packets, POST /api/v1/leave/payroll/packets/:id/review y GET /api/v1/leave/payroll/periods; panel de RR. HH. Paquetes con doble revisión. No hay evidencia de build/typecheck ni pruebas autenticadas en navegador.

**Documento del contrato:** docs/workforce/LEAVE_PAYROLL_EVIDENCE_PACKETS_V1.md.

**Alcance:** el paquete documental no calcula importes ni horas pagables, no sustituye la firma de nómina, no interactúa con Stripe ni con el proveedor de salarios, no modifica fichajes, no crea tt_payroll_exports ni activa pagos.

### Inspección documental, API e interfaz

Se añadió GET /api/v1/leave/payroll/packets/[id] con filtro de tenant y autorización admin, y la vista de comprobantes de cada paquete en app/asistencia/ausencias/payroll-packets.tsx. La interfaz exige que se abra el manifiesto antes de mostrar las acciones de segunda revisión. El procedimiento SQL continúa siendo la autoridad final sobre permisos y datos fuente. Se añadió prueba de contrato estática en tests/leave-payroll-packets-contract.test.mjs, **sin ejecución Node o navegador confirmada**. No cambia la cifra de 35 migraciones SQL aprobadas en QA.

## QA de mapeo de conceptos legales hacia nómina (2026-11-05)

**Migraciones 935–938:** aplicadas a Supabase `garciloga-qa`. **Total del módulo: 39**. Sin cambios SQL a producción.

### Verificaciones SQL reales (BEGIN/ROLLBACK)

| Caso | Resultado |
|---|---|
| Registrar concepto documental UNPAID_LEAVE / EU_STD y reutilizarlo sin duplicación | PASS |
| Rechazar intento de clasificar licencia sin sueldo como VACATION_STATUTORY / MX_LFT | PASS |
| No aceptar revisión de mapeo mientras existan comprobantes sin clasificar | PASS |
| Asignación idempotente: mismo identificador no duplica concepto ni movimiento | PASS |
| Intentar asignación adicional al mismo comprobante: denegado | PASS |
| Persona que preparó el paquete intenta aprobar su propio mapeo: denegado | PASS |
| Supervisor ajeno intenta revisar clasificación: denegado | PASS |
| Consulta de catálogo utilizando otro tenant sin membresía: denegada | PASS |
| Otra persona administradora puede reconocer el mapeo sin autorizar nómina | PASS |
| Clasificación y revisión son inmutables; actualizar concepto después de cerrar no es posible | PASS |
| Devolución de un mapeo, nueva emisión del paquete y nueva revisión: historial conservado | PASS |
| Ningún asiento de pago ni exportación tt_payroll_exports generado | PASS |

Scripts reproducibles: `supabase/tests/leave_payroll_concept_mapping.sql` y `supabase/tests/leave_payroll_concept_rework.sql`.

### Regresiones de toda la cadena, repetidas después de integrar el mapeo
- `leave_payroll_evidence_packets.sql`: **PASS**.
- `leave_payroll_concept_mapping.sql`: **PASS**.
- `leave_payroll_concept_rework.sql`: **PASS**.
- `leave_hr_review_payroll_handoff.sql`: **PASS**.
- `leave_interior_split_shift.sql`: **PASS**.

### Alcance y limitaciones
- Catálogo append-only por empresa: `code`, `label`, `category` (`leave_category`) y `jurisdiction`.
- Asignaciones trazables por comprobante y paquete. La base de datos comprueba el origen aprobado por turno, la jurisdicción, el periodo y la vigencia de la fuente.
- Revisión independiente con motivo registrado; autoaprobación bloqueada y nuevos mapeos no permitidos después de revisar.
- Cuando el mapeo se devuelve, el paquete original sigue inmutable y puede prepararse un nuevo paquete con los mismos comprobantes.
- API y frontend añadidos para registrar conceptos, seleccionar únicamente compatibles y pedir segunda revisión.
- El mapeo clasifica evidencia, **NO calcula conceptos salariales, percepciones, deducciones, horas pagables, impuestos, aportaciones ni moneda**.
- Todavía no hay compilación Next.js ni tests Node ejecutados satisfactoriamente ni sesiones autenticadas de navegador; `tests/leave-payroll-concept-mapping-contract.test.mjs` está escrito, pendiente de ejecución.
- RLS de las tablas nuevas, sin policies para browser, es intencional: sólo se accede mediante RPC validadas en backend. Un índice nuevo cubre la FK de draft reportada por asesor.

## QA · Constancia del propietario para traspaso documental (2026-11-05)

**Migración 939** verificada en `BEGIN/ROLLBACK`, aplicada únicamente a `garciloga-qa`. Acumulado Leave: **40 migraciones**.

| Comprobación | Resultado |
|---|---|
| Propietario activo distinto de preparador y mapper certifica snapshot de clasificación | PASS SQL QA |
| Administrador sin rol owner intenta certificar | RECHAZADO (PASS) |
| Propietario que fue preparador/mapper intenta certificar su propia evidencia | RECHAZADO (PASS) |
| SHA-256 del snapshot y readback de código legal/jurisdicción | PASS SQL QA |
| Mismo idempotency key no crea segunda constancia | PASS SQL QA |
| Modificar snapshot almacenado | RECHAZADO por inmutabilidad (PASS) |
| Lectura del documento por admin no propietario | RECHAZADA (PASS) |
| Fuente modificada tras constancia: estado STALE_OR_UNVERIFIED, sin documento | PASS SQL QA |
| Escrituras a exportaciones, tarjetas pagables o datos de prueba persistidos | 0 (PASS) |

Prueba reproducible: `supabase/tests/leave_payroll_transfer_owner_attestation.sql`. Se repitieron con PASS: `leave_payroll_concept_mapping.sql`, `leave_payroll_concept_rework.sql`, `leave_hr_review_payroll_handoff.sql`, `leave_payroll_evidence_packets.sql`.

Permisos verificados: usuarios `authenticated` no pueden invocar RPC ni leer la tabla; `service_role` no puede insertar directamente en la tabla; revisión independiente comprobada en la función. Asesor rendimiento: sin nuevos warnings sobre FK sin índice. Aviso de seguridad `rls_enabled_no_policy` intencionado: tabla cerrada al acceso directo.

Interfaz y endpoints añadidos: `payroll-transfer.tsx`, `GET /api/v1/leave/payroll/packets/[id]/transfer`, `POST /api/v1/leave/payroll/packets/[id]/transfer/attest`. La UI requiere revisión de clasificación completa y propietario activo para presentar el flujo. **No hay compilación Next.js ni typecheck verificados.**

### Investigación de Vercel sin contacto con producción
- Se desplegó una **preview** en proyecto separado `codezero-practice-engine`, desde la rama del PR #584. Vercel reportó READY.
- Los eventos de build muestran explícitamente `npm run build` → `node build-site.mjs`, un motor estático sin credenciales Supabase. **Este resultado NO prueba el build de Next.js de Garciloga.**
- No se creó una preview de la aplicación principal porque no hay una configuración comprobada que asegure una conexión exclusiva a Supabase QA para esta rama. Producción permanece intacta.

Documento: `docs/workforce/LEAVE_PAYROLL_TRANSFER_OWNER_ATTESTATION_V1.md`. Sigue pendiente proveedor real, autorización económica separada, contrato de conceptos y credenciales de ambiente de prueba.

## Producto Time Off sin nómina: reasignación de responsables (2026-11-05)

**Decisión comercial:** no se ofrecerá nómina por ahora. Se retiraron las pantallas y consultas de nómina del panel de Ausencias y se deshabilitaron las diez rutas /api/v1/leave/payroll/** (404 MODULE_NOT_OFFERED). El código previo permanece dormante sólo para referencia; producción no se modificó.

**Migraciones 940–942 en Supabase QA**, total acumulado **43**. Ninguna aplicada a producción.

- Evento de reasignación append-only leave_manager_reassignment_events con secuencia monotónica, razón, administrador HR, supervisor anterior y actual, y clave idempotente.
- No cambia la asignación original de la etapa, ni acciones históricas, ni saldos o permisos.
- El destino siempre se obtiene del organigrama vigente: membresía activa de la empresa, reports_to y rol autorizado.
- El supervisor anterior pierde visibilidad/acción tras el cambio de organigrama, antes incluso de reasignar. El nuevo requiere una reasignación auditada de RR. HH.
- Bandeja de aprobaciones ahora usa consulta protegida leave_list_actionable_approval_steps; RR. HH. tiene lista de desajustes y botón para corregirlos.
- Un supervisor inactivo, una empresa ajena, un actor no administrador, un empleado sin responsable válido o una solicitud ya aprobada no pueden ser reasignados.

Pruebas SQL reales con BEGIN/ROLLBACK, **5/5 PASS**:
1. supabase/tests/leave_manager_reassignment_audit.sql: cambio A → B, actor antiguo y nuevo denegados antes de autorización HR, HR realiza reenvío, actor nuevo aprueba, inmutabilidad, idempotencia, y negativas por inactividad, tenant y estado final.
2. supabase/tests/leave_manager_reassignment_multiple_changes.sql: secuencia A → B → A, dos eventos inmutables, sólo último supervisor puede aprobar.
3. supabase/tests/leave_partial_intervals.sql.
4. supabase/tests/leave_interior_split_shift.sql.
5. supabase/tests/leave_mx_anniversary_catchup.sql.

Verificación: cero registros residuales en leave_requests, leave_approval_actions, leave_approval_steps, leave_manager_reassignment_events y empleados QA. Browser no puede ejecutar la RPC de reasignación ni insertar/consultar directamente los eventos; service_role sólo puede usar RPC controladas. Índice de FK nueva agregado en migración 942: sin alertas de FK faltante.

Verificación de cierre comercial por código: 10 de 10 endpoints de nómina con return 404 explícito por handler. Tests de contrato escritos pero Node sin ejecución confirmada: tests/leave-manager-reassignment-contract.test.mjs y tests/leave-no-payroll-offering-contract.test.mjs.

**Pendientes:** build Next.js, TS typecheck, QA autenticado multiempresa, conciliación de cambios posteriores de turnos, gestión de festivos regionales, notificaciones y delegados. Las E2E no son bloqueo automático. PR #584 permanece DRAFT, sin merge ni deploy.

Alcance: docs/workforce/TIME_OFF_SCOPE_NO_PAYROLL_20261105.md.

## QA de los cuatro frentes operativos de Time Off — 2026-11-05

**Solo QA**: migraciones 943–951 aplicadas en garciloga-qa; total del PR: **52 migraciones**. Producción intacta.

| Prueba con transacción revertida | Resultado |
|---|---|
| Calendario regional: crear/publicar/editar con revisión 1→2, conservar historial | PASS |
| Calendario: fecha inexistente, duplicado, actor no admin, empresa ajena | RECHAZADO (PASS) |
| Notificaciones: nuevo permiso llega al supervisor adecuado | PASS |
| Cambio de responsable: empleado y nuevo supervisor reciben aviso interno, sin motivo privado | PASS |
| Aprobación: empleado recibe aviso, no duplicado | PASS |
| Delegación: supervisor activo deja temporalmente su etapa a otro responsable | PASS |
| Delegación revocada: antiguo delegado ya no ve ni aprueba solicitudes | PASS |
| Delegación futura: no concede acceso antes de vigencia; máximo 45 días | PASS |
| Cambio directo de turno congelado por permiso parcial aprobado | RECHAZADO (PASS) |
| Propuesta de modificación: auditoría, revisión y saldo original intacto | PASS |
| Cambio permitido en turno de permiso completo: alerta y revisión conservando libro mayor | PASS |
| Reasignación sucesiva de supervisor y regresiones de parcial/FIFO/devengo | PASS |

**Regresiones reejecutadas en conjunto 9/9 PASS**:
- supabase/tests/leave_regional_holiday_calendars.sql
- supabase/tests/leave_inapp_approval_notifications.sql
- supabase/tests/leave_temporary_manager_delegation.sql
- supabase/tests/leave_shift_change_audit.sql
- supabase/tests/leave_shift_change_applied_review.sql
- supabase/tests/leave_manager_reassignment_multiple_changes.sql
- supabase/tests/leave_partial_intervals.sql
- supabase/tests/leave_future_maturity_conversion.sql
- supabase/tests/leave_mx_anniversary_catchup.sql

**Errores encontrados y corregidos en QA**:
1. PostgreSQL no admite min(uuid) en el procedimiento de festivos; migración 944 usa agregación de UUID ordenados.
2. Un aviso inicial de permiso se disparaba antes de generar el paso de aprobación; migración 946 ordena el trigger después de la planificación.
3. El bloqueo de turnos parciales LEAVE_PARTIAL_SHIFT_LOCKED impedía la edición directa posterior, de forma correcta. Migración 949 ofrece propuesta auditable sin modificar el turno.
4. Fechas de turnos nocturnos se comprueban según zona del empleado, no UTC, desde migración 950.
5. Asesor de rendimiento reportó una FK de calendario sin índice; migración 951 añadió cobertura. Solo quedan warnings de índices no utilizados con QA sin registros.

**Permisos**: autenticados no ejecutan directamente RPC de publicación festiva, delegación ni propuesta de cambio de turno. Tablas nuevas con RLS, sin políticas directas por diseño; se accede a través de RPC validadas desde backend.

**Verificación de limpieza posterior**: leave_holiday_calendar_revisions 0, leave_manager_delegations 0, leave_manager_delegation_revocations 0, leave_shift_change_alerts 0, leave_shift_change_reviews 0, leave_requests 0, business_ops_notifications con tipo leave.* 0 y tt_payroll_exports 0.

**Queda pendiente fuera de QA SQL**: compilación Next.js, TypeScript, ejecución de tests Node, sesiones autenticadas por rol/tenant, notificaciones por email/push, conciliación efectiva de cambio de turno congelado y extracción del código de nómina histórico antes de release. E2E no bloquea automáticamente un lanzamiento.
