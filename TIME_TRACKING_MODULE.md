# Módulo Time Tracking (Clock-In, asistencia y pre-nómina) — 2026-11-08

Módulo comercial `time_tracking` de Garciloga Company. Esquema, motor de cálculo, API v1, worker e interfaz web/móvil (`/asistencia` y `/asistencia/equipo`). Sin desplegar.

## Activación

- Catálogo: `lib/commercial-catalog.ts` → `time_tracking` (producto `company`, `billing: contract`, **sin precio aprobado**, no vendible en checkout).
- Semilla: `public.commercial_modules('time_tracking')` en la migración `20261108090000_time_tracking_module.sql`.
- Activar para una empresa: fila en `organization_module_subscriptions` con `source='contract'`, `status='active'` y luego `commercial_recompute_entitlements(org, actor)`. El derecho aplica a toda la empresa (no por asiento).
- Sin el derecho activo, `tt_my_context()` devuelve rol nulo: la API responde `403 MODULE_NOT_AVAILABLE` y RLS no devuelve filas.

## Interfaz

- **`/asistencia`** (empleado): checada con cronómetro, estado y alertas preventivas; entrada, comida, descanso pagado y salida con atestación (descansos, incidente, tiempo sin registrar). Envía GPS si el navegador lo permite. Sin conexión guarda las marcas en el dispositivo y las sincroniza como lote offline al reconectar. Además: últimos 14 días con cubetas, avisos, solicitud de corrección y firma/disputa del periodo.
- **`/asistencia/equipo`** (supervisor+): quién está en turno, turnos por cubrir, anomalías con resolución individual o en lote (no puede resolver las propias), correcciones pendientes, tabla del periodo con aprobación por empleado y, para administradores, tickets de RR. HH., alta de periodos y cierre con descarga de CSV.
- **`/asistencia/configuracion`** (administrador; supervisores solo turnos): ajustes de empresa (zona horaria, moneda, inicio de semana, frecuencia de nómina, umbral de cobertura), sucursales, proyectos, alta de empleados vinculando su cuenta (o solo kiosco), geocercas circulares con Wi-Fi/IP, calendarios de festivos con carga automática de los obligatorios LFT art. 74, editor de políticas (preset legal + formulario de las reglas más usadas + JSON avanzado, validado completo antes de guardar y versionado), asignación por empresa/sucursal/empleado y programación de turnos con repetición, días de la semana, turnos nocturnos y puestos críticos.
- Menú: "Mi asistencia" (personal) y "Asistencia del equipo" (equipo) solo aparecen con el derecho `time_tracking` en la empresa seleccionada. Textos solo en español por ahora.

## Archivos

| Capa | Archivo |
|---|---|
| Tipos | `lib/time-tracking/types.ts` |
| Políticas (presets MX LFT / US FLSA / UE WTD, herencia, validación) | `lib/time-tracking/policy.ts` |
| Máquina de estados | `lib/time-tracking/state-machine.ts` |
| Motor `calculateDailyTimecard` | `lib/time-tracking/engine.ts` |
| Captura offline, geocercas, IP/Wi-Fi, biometría, reloj | `lib/time-tracking/capture.ts` |
| Proactivos: descanso entre jornadas, atestación, alertas, cobertura | `lib/time-tracking/proactive.ts` |
| Exportación a nómina (JSON + CSV) | `lib/time-tracking/payroll-export.ts` |
| Servidor (auth, contexto, persistencia, retroactivos) | `lib/time-tracking/server.ts` |
| SQL (30 tablas `tt_*`, 12 ENUM, RLS, triggers, RPC) | `supabase/migrations/20261108090000_time_tracking_module.sql` |
| Pruebas | `tests/time-tracking-engine.test.mjs`, `scripts/time-tracking-db-check.mjs` |

## Modelo de seguridad

- **Lectura** (rol `authenticated`): supervisores (`owner/admin/manager/supervisor`) ven su empresa; el empleado solo sus propios registros. Bitácora, tickets de RR. HH. y exportaciones: solo administradores.
- **Configuración** (sucursales, proyectos, políticas, geocercas, festivos, empleados): administradores vía RLS. Turnos: supervisores.
- **Captura, cálculo, resoluciones y cierres**: el backend autoriza con la sesión del usuario (`tt_my_context`) y escribe con `service_role`. Los clientes no tienen INSERT/UPDATE/DELETE sobre esas tablas.
- **Inmutabilidad**: `tt_time_punches_raw`, `tt_punch_audit_logs` y `tt_payroll_exports` rechazan UPDATE/DELETE/TRUNCATE por trigger, también para `service_role`. Una corrección agrega una marca nueva (`source='CORRECTION'`); la original nunca se edita.
- **Congelamiento**: con el periodo `LOCKED/EXPORTED`, tarjetas, cubetas y asignaciones no se pueden escribir (trigger). Un recálculo posterior genera `tt_retroactive_adjustments` hacia el siguiente periodo abierto, que se exportan marcados como retroactivos.
- Composite FKs `(organization_id, id)` impiden mezclar datos entre empresas aunque falle la capa de aplicación.

## API v1

Todas reciben `organizationId`; las mutaciones exigen `Origin` de confianza, sesión y límite de tasa.

| Endpoint | Quién | Qué hace |
|---|---|---|
| `POST /api/v1/punches` | empleado; supervisor en modo kiosco (`employeeId`) | Lote ≤50 marcas offline-first, idempotente por `clientPunchId`. Valida secuencia, ventana de entrada (BLOCK), descanso entre jornadas (BLOCK), bloqueo de regreso anticipado, geocerca/Wi-Fi/IP/biometría según modo, ubicación simulada, reloj manipulado. Guarda también las rechazadas. Calcula al recibir CLOCK_OUT. |
| `GET /api/v1/employees/{id\|me}/shift-status` | empleado / supervisor | Estado, cronómetro, minutos trabajados, alertas preventivas ("Te quedan 10 minutos para iniciar tu descanso obligatorio"), reglas de hoy. |
| `POST /api/v1/timecards/calculate` | supervisor o `Bearer $CRON_SECRET` | Ejecuta el motor sobre una sesión y persiste cubetas, asignaciones, anomalías, banco de horas y tickets. |
| `POST /api/v1/exceptions/{id}/resolve`, `POST /api/v1/exceptions/resolve-batch` | supervisor (no propias) | `APPROVED_PAID / APPROVED_UNPAID / REJECTED / EXCUSED`; rechazar o no pagar exige comentario. Recalcula si afecta horas extra. |
| `POST /api/v1/punches/correction-request` | empleado | Solicitud por olvido; respeta el límite mensual de la política. |
| `POST /api/v1/punches/correction-request/{id}/review` | supervisor (no propias) | Aprueba (crea marca append-only, valida secuencia, recalcula) o rechaza. |
| `POST /api/v1/payroll-periods/{id}/signoff` | empleado / supervisor | Firma del empleado (SHA-256 del resumen), disputa o aprobación del supervisor; una firma vieja no se puede aprobar. |
| `POST /api/v1/payroll-periods/{id}/lock` | administrador | Cierra (bloquea si hay sesiones abiertas o bloqueadas por RR. HH.; anomalías pendientes o firmas faltantes solo con `overrideReason` auditado), genera `garciloga.time-tracking.payroll.v1` + CSV con SHA-256 y marca EXPORTED. Si la exportación falla, un nuevo POST la reanuda. |
| `GET /api/cron/time-tracking-coverage` | `Bearer $CRON_SECRET` | Retardos críticos → turno abierto + ofertas a candidatos elegibles; auto-cierre de sesiones vencidas. |

Ejemplo de marca:

```json
{
  "organizationId": "…",
  "isOfflineSync": true, "deviceBootId": "b-77", "deviceUptimeAtSendMs": 36000000,
  "punches": [{
    "clientPunchId": "a1b2c3d4e5", "type": "CLOCK_IN", "recordedAtUtc": "2026-11-09T15:00:12Z",
    "timezoneOffsetMinutes": -360, "ianaTimezone": "America/Mexico_City",
    "geo": { "lat": 19.4326, "lng": -99.1332, "accuracyMeters": 12 },
    "monotonicUptimeMs": 3600000, "deviceBootId": "b-77", "livenessScore": 0.93, "biometricMatch": true
  }]
}
```

## Motor de cálculo

Orden: marcas → máquina de estados → auto-cierre → redondeo (entrada, salida y descansos por separado) → ventana de entrada anticipada y retardos → descansos (duración, ventana, deducción automática) → clasificación minuto a minuto en hora local (nocturno, domingo, festivo, proyecto) → horas extra escalonadas diarias y semanales → preaprobación → banco de horas → primas y montos → descanso entre jornadas, verificación y atestación.

Cubetas: `REGULAR, OVERTIME_150/200/300, NIGHT_DIFFERENTIAL, SUNDAY_PREMIUM, HOLIDAY_WORKED, PAID_BREAK, UNPAID_MEAL_DEDUCTION, TARDINESS_DEDUCTION, COMP_TIME_ACCRUED`. Las primas son multiplicadores **adicionales** al salario ordinario (prima dominical 0.25, festivo 2.0 → 300 % total).

### Supuestos legales (revisar con un especialista laboral antes de producción)

- **México (LFT)**: jornada máxima 8 h diurna / 7 h nocturna / 7.5 h mixta; jornada nocturna 20:00–06:00 y mixta que pasa a nocturna con ≥3.5 h nocturnas (art. 60–61). Extra al 200 % hasta 3 h diarias, 3 días y 9 h por semana; todo excedente (incluido el de más de 3 h en un día o un 4.º día) se paga al 300 % (art. 66–68). Prima dominical 25 % (art. 71). Festivo trabajado: pago adicional doble (art. 75). Descanso entre jornadas de 12 h es configurable (la LFT no fija un número general).
- **EE. UU. (FLSA federal)**: >40 h semanales al 150 %, sin extra diaria federal; reglas estatales (p. ej. California) se configuran con `dailyTiers`. Redondeo de 15 min simétrico (29 CFR 785.48).
- **UE (Directiva 2003/88/CE)**: 11 h de descanso diario, tope de 48 h semanales como alerta; las primas dependen de cada país/convenio.
- La deducción por retardo (`deductLateMinutes`) solo tiene sentido en esquemas con salario base; para pago por hora el tiempo no trabajado ya no se paga.

## Limitaciones conocidas

- GraphQL no incluido (solo REST). La interfaz no tiene traducciones (en/fr/pt-BR) ni pantallas para departamentos, sindicatos, centros de costo, tareas o geocercas poligonales (se cargan por SQL); la asignación de políticas por departamento/sindicato tampoco está en la pantalla.
- `deviceSignatureHash` se compara contra el SHA-256 del payload canónico: es **integridad**, no autenticidad. Para autenticidad hace falta una llave por dispositivo (p. ej. Play Integrity / App Attest).
- La biometría (vida y coincidencia facial) la debe resolver un proveedor en el dispositivo o un servicio externo; el backend solo aplica el umbral y guarda la referencia.
- El worker necesita un programador cada ~5 min (el cron de Vercel del proyecto es diario); no se agregó a `vercel.json`.
- Vencimiento del banco de horas (`expiryDays`) se registra en `expires_on` pero aún no hay proceso que lo liquide.
- Acumulación de retardos por periodo (`evaluateTardinessAccumulation`) está implementada en el motor, pero todavía no se aplica automáticamente al cerrar el periodo.

## Verificación

- `npm run test:time-tracking` — 17 pruebas del motor, captura, proactivos y exportación.
- `npm run test:time-tracking:db` — migración real sobre PGlite: activación por contrato, RLS por empresa y empleado, append-only, unicidad de sesión abierta, traslape de turnos, FK compuestas, versionado de políticas, cierre/exportación y revocación del derecho.
- `npm run typecheck` y `next build` (compila `/asistencia`, `/asistencia/equipo` y las rutas `/api/v1`).
- Pruebas del editor de políticas, festivos LFT y conversión de hora local (`tests/time-tracking-config.test.mjs`) y de navegación (`tests/time-tracking-navigation.test.mjs`) y las suites de menú existentes.
- **No ejecutado**: rutas y páginas contra Supabase real, revisión visual en navegador/Android, E2E y aplicación de la migración en producción.
