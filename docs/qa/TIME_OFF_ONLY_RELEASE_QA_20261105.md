# QA — Time Off sin nómina, PR #596

Fecha: 2026-11-05. **No se desplegó ni fusionó**. Rama `feat/time-off-only-clean-20261105`, nacida del main avanzado `4215818ea4982627a6138c2d767df9fb37c527c9`.

## Separación estructural
- Se seleccionaron 109 archivos del PR #584, se excluyeron 42, y se añadieron migración separada de RR. HH. y documento de release; posteriormente se incorporaron una prueba SQL de RR. HH. y dos correcciones de contratos Node.
- Las migraciones nuevas de Time Off son `20261109090000`–`20261109092700`, `20261109092800_leave_pto_hr_review_only.sql` y `20261109094000`–`20261109095100`. Las migraciones 929–939 de nómina no se incluyen.
- No existen rutas `app/api/v1/leave/payroll/**`, componentes `payroll-*.tsx`, ni tablas/rutas nuevas de exportación salarial.
- Los 8 archivos previamente existentes de Time Tracking que se modifican se compararon con el ancestro común: main mantenía el mismo contenido previo, por lo que no se sobrescribieron cambios recientes en ellos.
- La diferencia frente a `main` es un solo commit inicial con archivos seleccionados, más pequeños commits de pruebas; ninguna fusión de la rama original.

## Evidencia ejecutada en Supabase QA
Se repitieron **13 pruebas SQL completas** desde el nuevo PR, todas **PASS**:
- leave_future_accrual_commitments
- leave_future_maturity_conversion
- leave_inapp_approval_notifications
- leave_interior_split_shift
- leave_manager_reassignment_audit
- leave_manager_reassignment_multiple_changes
- leave_mx_anniversary_catchup
- leave_partial_intervals
- leave_regional_holiday_calendars
- leave_shift_change_applied_review
- leave_shift_change_audit
- leave_shift_evidence_capture
- leave_temporary_manager_delegation

**Una prueba adicional de RR. HH. sin nómina, PASS**: `supabase/tests/leave_hr_evidence_review_only.sql`, con `CREATE OR REPLACE FUNCTION` de la candidata dentro de una transacción reversible en Supabase QA. Verifica que la conciliación se puede validar/devolver sin crear documentos salariales, con actor autorizado, separación de empleado, idempotencia y evidencia inmutable. El reemplazo temporal de función se revirtió con `ROLLBACK`.

## Auditoría de código
- Los 41 archivos de migración de la candidata se inspeccionaron para dependencias de los componentes excluidos; no se hallaron referencias a `leave_payroll_*`, `tt_payroll_periods` ni endpoints de nómina en las nuevas migraciones.
- Se verificaron los imports relativos en **55 archivos** TypeScript/JavaScript de la candidata, contra el árbol real de GitHub (6422 entradas); **ningún destino faltante**.
- Se añadió el test de contrato `tests/leave-release-no-payroll.test.mjs` para que futuras revisiones detecten rutas/migraciones salariales agregadas por error. Aún no se ejecutó `node --test`.

## Estado seguro y límites
El proyecto `garciloga-qa` tiene **52 migraciones de la rama antigua**, incluidas estructuras históricas de nómina. Por eso las 14 pruebas transaccionales anteriores verifican comportamiento sobre QA existente, **no demuestran una instalación desde cero de estas 41 migraciones**. Para el siguiente gate se necesita DB aislada sin migraciones anteriores, sin alterar producción.

Los workflow jobs CI, Security y Release terminan con `failure` y **0 steps** en la candidata, de modo que no hay resultado válido de build, TypeScript o pruebas ejecutadas por GitHub Actions.

**Pendiente antes de fusionar o publicar**: ensayo de migración limpia, build Next.js, `npm run typecheck`, `npm test`, revisión multiempresa con sesiones autenticadas y validación visual. E2E no es bloqueo automático, pero seguridad multiempresa y ausencia de dependencias salariales sí requieren certificación.


## Refuerzo de acceso multiempresa y conciliación (5 nov, continuación)
- Se centralizó la autorización de empleado en `lib/time-tracking/employee-attendance-access.ts`: empleado propio, supervisión directa activa o administración dentro de la misma organización. RR. HH. conserva consulta de evidencia histórica de exempleados de su propia empresa.
- Estado de turno, kiosco de fichajes y consulta de conciliación usan el mismo control, evitando que un gerente vea o fiche por cualquier otro trabajador de la organización.
- Se añadieron filtros explícitos `organization_id` y `employee_id` a consultas de sesiones/fichajes y a la actualización de la proyección de sesión en el endpoint de captura.
- Las dos bandejas de turnos/conciliación ahora comprueban que coincidan `employee_id` del intervalo, la solicitud aprobada y el turno real. No hay modificaciones automáticas a turnos ni al ledger.
- Prueba de contrato nueva: `tests/leave-tenant-attendance-contract.test.mjs` (controles de alcance y de pertenencia).
- Se releyeron 7 archivos de la rama desde GitHub y se verificaron **13 condiciones estáticas: 13/13 presentes**. Esta comprobación **no sustituye** `node --test`, `npm run typecheck`, `npm test`, `npm run build`, sesiones reales ni una instalación limpia de migraciones.
- **Sin fusión ni despliegue**; no se activó nómina. E2E sigue sin ser gate automático, pero los chequeos de compilación y aislamiento multiempresa siguen pendientes.


## Conciliación de ausencias contiguas y cierre de alertas (5 nov, continuación autónoma)
- Se detectó que `attendanceWindowForPartialLeave` dependía del orden de entrega de los intervalos. Dos ausencias adyacentes al comienzo/final del turno podían dar lugar a falsos retrasos.
- Se movió el cálculo puro a `lib/time-tracking/leave-attendance-window.ts`, donde se recortan y normalizan intervalos aprobados (unión, solapamientos y adyacencia) antes de reducir las ventanas de asistencia. Las ausencias interiores siguen conciliándose separadamente.
- Un turno completamente cubierto devuelve `null` como ventana de asistencia para no generar falsos `LATE_FOR_SHIFT`. El turno original, las fichadas y el ledger permanecen inmutados.
- El endpoint de estado de turno responde `LEAVE_COVERAGE_UNAVAILABLE` (HTTP 503) si la consulta o los intervalos de cobertura son inválidos, en vez de emitir alertas injustificadas.
- Cuando una bandeja de conciliación queda vacía tras verificar pertenencia, se evita consultar empleados con una lista de identificadores vacía.
- Nuevas pruebas reales **en una copia aislada del módulo puro**: `node --experimental-strip-types --test tests/leave-attendance-window.test.mjs`, **8/8 PASS**, incluida la invariancia ante **120 permutaciones** de cinco intervalos. Se ejecutó además `tsc --noEmit --strict` para el módulo aislado usando un stub del tipo `ScheduledShift` con la misma forma que la definición actual en el repositorio: PASS.
- **Límite de la evidencia:** no se ha descargado ni ejecutado el repositorio íntegro. No equivalen a `npm test`, `npm run typecheck` ni `npm run build` en la rama; tampoco prueban las 41 migraciones desde una DB limpia.
- **Sin merge, sin despliegue, sin nómina.** GitHub Actions sigue sin proporcionar un build certificado.


## Revisión de integración y prueba aislada — 5 nov 2026 (16:10–17:00 CDMX)
- El PR #596 seguía en borrador, con 27 commits por delante de `main`, cero detrás, antes de esta corrección. No se fusionó con una rama histórica.
- GitHub Actions del commit `f6dcd8c6`: CodeZero CI, Security y Release certification terminados en `failure`, pero el trabajo de build y los otros trabajos consultados devolvieron **0 pasos**. No hay evidencia de fallo de `tsc` o `next build` ni de compilación exitosa.
- El entorno local solo contiene la copia aislada del módulo de ventanas de asistencia, sin el repositorio Next.js completo ni sus dependencias. No se pudo ejecutar `npm ci`, `npm test`, `npm run typecheck` o `npm run build` del proyecto completo. El CLI Vercel no se invocó para crear despliegues.
- Prueba ejecutada: `node --experimental-strip-types --test tests/leave-attendance-window.test.mjs` en copia aislada **8/8 PASS** y `tsc --noEmit --strict` del helper de horario **PASS**. No equivale a pruebas multiempresa ni a build completo.
- Se detectó una brecha de integración: `shift-status` leía solo `leave_request_intervals`; una solicitud `APPROVED` de día completo no tiene un intervalo parcial y podía producir una falsa alerta `LATE_FOR_SHIFT`.
- Se incorporó `lib/time-tracking/leave-day-coverage.ts` con detección pura de cobertura completa y validación fail-closed de `excluded_dates_breakdown`; `leave-coverage-server.ts` consulta solamente permisos aprobados del mismo tenant/empleado y día; el endpoint consulta el **día local del comienzo del turno**, importante para turnos nocturnos.
- Prueba nueva `tests/leave-full-day-coverage.test.mjs`: **7/7 PASS** en una copia aislada de los dos archivos de prueba/función, cuyos SHA Git coincidieron con los blobs reales de la rama (`0dfc542b` / `8c800546`). Se verificaron adicionalmente **6 aserciones estáticas contra los archivos originales leídos de GitHub**, no contra el entorno aislado. `tsc --noEmit --strict` del helper puro: **PASS**.
- El esquema real de la candidata define `start_day_portion`, `end_day_portion` NOT NULL con DEFAULT `FULL_DAY` y `excluded_dates_breakdown` JSONB NOT NULL DEFAULT `[]`; los nuevos selectores usan esas columnas.
- Vercel: la búsqueda de despliegues para el commit `8bdd13d9` del PR #596 devolvió **0**. Las builds `READY` de otras ramas no certifican esta.
- **Sin evidencia de compilación completa ni migración limpia ni sesiones reales de distintos roles/organizaciones**. Mantener DRAFT; sin merge, sin deploy y sin nómina. E2E sigue siendo no bloqueante por sí sola.

## Cierre de integración y compilación — 5 noviembre, iteración posterior
- Se corrió una compilación real en Vercel del commit `e6872279`. Pasó la fase de compilación Next.js, pero TypeScript falló en `app/api/v1/leave/team-requests/route.ts` debido a un parámetro con `any` implícito. Corregido en `70e35b8d`: validar runtime del JSONB de la bandeja de aprobaciones y tipar los elementos.
- La compilación posterior de `70e35b8d` halló un parámetro `employeeId` de tipo desconocido en `lib/leave/server.ts`. Se corrigió con guardas explícitas de tipo para empleados y políticas, commit `fdce65f7`.
- Se integró una puerta de pruebas real en `package.json`: el `prebuild` ahora ejecuta `node --experimental-strip-types --test tests/leave*.test.mjs` en Vercel. La primera ejecución detectó una expresión regular demasiado estricta sobre espacios de la condición de pertenencia de turno; corregida en `988b8443`.
- Se verificaron además **15/15 pruebas locales** de ausencia y ventanas de asistencia y **10 comprobaciones estáticas** de pertenencia a empresa/empleado, autorizaciones y conciliación contra archivos leídos de la rama.
- Supabase QA (`garciloga-qa`): `leave_requests`, `leave_ledger_entries`, `leave_request_intervals` y `time_off_policies` tienen RLS habilitado, sin privilegios directos SELECT para `anon` ni `authenticated`, con SELECT de `service_role`. La QA no contiene solicitudes o movimientos de Time Off reales; por tanto **no demuestra recorridos multiempresa autenticados**.
- Supabase producción (`codezero`): tiene `tt_shifts_scheduled` y tablas base relevantes, además de extensiones `uuid-ossp` y `pgcrypto`; **todavía no** tiene `leave_requests` ni `holiday_calendars`. La candidata introduce **41 migraciones** y requiere ensayo de su secuencia desde la estructura real de producción, no solo pruebas en una QA que ya contiene objetos de otras ramas.
- Se revisaron estáticamente los 41 SQL del PR para identificar modificaciones; la revisión no reemplaza su ejecución de prueba, bloqueo/tiempos, ni certificación de permisos y funciones tras migración.
- Vercel tiene una nueva compilación de `988b8443` y otra de `697827ff` solicitadas para la rama (ver el estado actual en Deployments; una build antigua no certifica el HEAD reciente).
- **No se ha fusionado, migrado ni desplegado producción.** E2E continúan no bloqueantes por sí solas; un build y secuencia migratoria seguros siguen siendo necesarios.
