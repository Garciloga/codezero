# Garciloga Free: Clock In, Time Tracking y Time Off básico
Fecha: 2026-11-04. Rama: `feat/free-org-basic-clock-timeoff-20261104`.

## Alcance gratuito
- Hasta **5 empleados + 1 responsable**, igual que PR #556.
- Registro real de entrada, inicio/fin de descanso y salida; notas opcionales de jornada.
- Horas netas calculadas desde marcas del servidor (descansos descontados), historial personal de 30 días y visualización de jornada abierta.
- Solicitud de ausencia: vacaciones, permiso personal u otro permiso (máximo 31 días por solicitud). Estado pendiente, aprobado o rechazado. No se calcula saldo vacacional ni días legales.
- Responsable: resumen de horas por empleado, solicitudes de equipo, aprobación/rechazo y exportación CSV con mitigación de inyección de fórmulas.
- Sin GPS, biometría, fotografía, geovallas ni cálculos automáticos de nómina. El historial indica explícitamente horario de Ciudad de México; las marcas se guardan como UTC.

## Aislamiento y seguridad
- Tablas `free_work_sessions`, `free_time_command_results`, `free_time_off_requests` con RLS habilitada, sin acceso directo de `anon` ni `authenticated`.
- RPCs de servicio con usuario tomado de sesión verificada, organización activa, pertenencia actual, rol de responsable para aprobaciones, rate limit y comprobación de origen. No comparten los derechos `tt_*` del módulo premium.
- Exclusión de dos jornadas simultáneas mediante índice parcial + bloqueo de organización.
- Acciones idempotentes por `request_id`; el servidor determina las fechas y las pausas.
- Los empleados únicamente leen sus propios tiempos y solicitudes. El responsable puede ver el resumen de la empresa; el CSV requiere el rol de propietario original.
- Empleado retirado o Free→Enterprise cierra automáticamente las jornadas abiertas sin borrar historia.

## Conversión Free→pago
- Se conservan jornadas y ausencias anteriores para **consulta histórica de miembros autorizados** de la organización pagada, bajo `/organizations/free/[organizationId]/work`.
- El flujo de marcación gratuito se deshabilita en la organización convertida.
- El módulo premium `/asistencia` **no** recibe automáticamente importación a `tt_*`. Requiere habilitación comercial/configuración separada; no se finge continuidad de nómina.
- La organización pagada dispone de un enlace al historial anterior si tiene origen Free.

## Evidencia QA
- Migración `20261108120000_free_basic_time_tracking.sql` aplicada en Supabase QA; las correcciones en RPC y triggers se verificaron vía `execute_sql` y el SQL final versionado se volvió a ejecutar en una transacción con rollback.
- SQL QA transaccional PASS: alta, replay de marca, descanso, salida, solicitud, aprobación solo del responsable, rechazo de nuevas marcas tras archivar, historia preservada y autocierre por retiro/upgrade.
- Privilegios SQL: `authenticated` y `anon` no pueden leer directamente tablas ni ejecutar las RPCs; `service_role` sí.
- Registros temporales borrados por rollback; tablas QA vacías.
- Test de contrato: `node --test tests/free-basic-time.test.mjs` ejecutado en `prebuild`.
- Prueba de extremo a extremo de navegador autenticado **pendiente**. No declarar E2E PASS.

## Publicación
1. Integrar primero PR #556, luego #557 y por último este PR.
2. Aplicar en orden las migraciones Free, upgrade, y la migración básica de tiempo.
3. Desplegar a Vercel producción solo después de READY y revisión de ruta/regresión.
4. Validar con cuenta Free verificada, 2 trabajadores y un responsable: entrada, descanso, salida, aprobación y aislamiento.
5. Confirmar que `/asistencia` premium no se desbloquea por este acceso y que el historial persiste tras un upgrade simulado en QA.
6. En fallo de frontend, revertir código sin eliminar tablas ni registros.

**No se ha desplegado esta nueva funcionalidad a producción.**