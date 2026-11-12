# Clock In/Out: extracción compatible de las protecciones de #677

Continuación para historial de ciclos de Time Off: [LEAVE-CYCLE-PAGINATION](PERFORMANCE-20261112-LEAVE-CYCLE-PAGINATION.md).

Continúa [DIRECTORY-PAGINATION](PERFORMANCE-20261112-DIRECTORY-PAGINATION.md). Base funcional `f20385a`; main previo `689c74a`; fuente reutilizada #677 `3b95b334`. Se extrae solo la protección de captura/offline. No se incorpora el PR completo, Harkat, sus cuatro migraciones, Login o cambios de bienvenida; #677 no se modifica ni se fusiona.

## Archivos y compatibilidad

- `lib/time-tracking/actor-binding.ts`, `lib/time-tracking/offline-queue.ts`: reutilizados byte por byte de #677; hashes de blob iguales a su fuente. Identidad esperada para rechazar páginas obsoletas, claves locales por organización/usuario, cola versionada, acuses por IDs enviados, conservación de pendientes sin acuse y almacenamiento que reporta errores.
- `app/api/v1/punches/route.ts`, `app/api/v1/employees/[id]/shift-status/route.ts`: se añaden únicamente las comprobaciones de identidad/versionado de #677 después de ttActor. No seleccionan empleado a partir de expectedUserId. Autenticación, permisos de kiosco, rate limits, contratos, periodos cerrados, estado, antifraude, idempotencia y Presence Shield permanecen en su código existente. Los clientes legacy sin versión/header conservan su compatibilidad; v2 exige actor.
- `app/asistencia/page.tsx`, `app/inicio/time-clock-widget.tsx`: pasan el userId autenticado y key organización/usuario a Checada, conservando sus controles de módulo, vista, edición y vigencia. FreeHomeClock no cambia.
- `app/asistencia/api.ts`: mensajes reutilizados para identidad obsoleta, versión inválida y cola ilegible.
- `app/asistencia/checada.tsx`: integra la cola/gates de #677 con Presence Shield de main. Se resuelven cinco regiones de conflicto conservando estados y avisos de GPS/QR, token y geolocalización originales, y mensajes VERIFIED/PROVISIONAL. La sincronización reconoce entradas provisionales sin presentarlas como verificadas.

La captura reclama una referencia síncrona antes de esperar GPS o HTTP y responde visualmente con «Registrando marca…». Captura y sincronización se excluyen mutuamente en la instancia; se añade la comprobación de captura pendiente al comenzar flush, además del guard de sincronización existente. Los controles usan busy/syncing y estados de recuperación. La cola se envía en lotes de hasta 50, igual al máximo de la API. Respuestas HTTP fallidas o acuses parciales no vacían pendientes indiscriminadamente.

Una marca que no puede guardarse queda en memoria y ofrece reintento con el mismo UUID/payload, GPS, QR y datos de declaración. Una respuesta 2xx sin veredicto coincidente no se presenta como confirmación. Las colas antiguas sin actor se conservan intactas y se avisa de que requieren revisión administrativa; no se atribuyen automáticamente a quien inicia sesión después. No se añade cifrado: una clave de almacenamiento no concede permisos ni es una frontera criptográfica.

No se cambian CSS, colores, transparencias, logotipos, animaciones, menús o reglas de presencia. Los botones/avisos de recuperación son feedback funcional para pendientes o errores, usando los estilos existentes. No hay nuevas dependencias, servicios, caché compartida, SQL o escrituras de producción.

## Evidencia y validaciones

- `tests/time-tracking-offline-queue.test.mjs`, `tests/time-tracking-actor-binding-runtime.test.mjs`: reutilizados de #677; este último añade un mock de Presence Shield para acreditar que rechazos de identidad ocurren antes de tocar presencia. Prueban aislamiento de claves, legado intacto, acuses parciales/concurrentes, corrupción, cuota, precedencia de autenticación, v2 y compatibilidad legacy.
- `tests/checada-first-action.test.mjs`, `tests/helpers/checada-fixture.mjs`: seis pruebas de los manejadores reales con hooks, HTTP, geolocalización, almacenamiento y timers simulados. Cubren doble toque antes del commit de React, feedback antes del GPS, QR/GPS y mensaje verificado, lote de 51 en 50+1, acuses parciales, marcas provisionales, exclusión captura/sync, almacenamiento bloqueado, reintento con mismo payload, identidad obsoleta y 2xx sin veredicto.
- `tests/inicio-time-clock-widget.test.mjs`, `tests/time-tracking-navigation.test.mjs`: se reutilizan las actualizaciones de #677 que comprueban la nueva función de claves y appendPunch en vez de la escritura antigua. Se mantienen sus demás aserciones de seguridad, navegación y Free.
- **54 casos PASS**, cero fallos, en diez archivos seleccionados. Incluye motor, configuración, contexto paralelo, navegación interna y conservación de evidencia provisional/disputada en recálculo.
- Semgrep estricto app/lib: **2.304 archivos, cero hallazgos y cero errores**; se comprobó que incluye ambos módulos reutilizados. Se conservan sus seis reglas.
- Detect-secrets focalizado: **15 archivos de código/pruebas**, cero hallazgos no permitidos. No se cambian detectores, exclusiones o lista permitida y no se declara resuelto el escaneo global anterior.
- Revisión React: referencias por instancia antes de await, dependencias de callbacks, remount por identidad, cleanup de listeners, feedback accesible y ausencia de estado privado compartido. No se introduce memoización o librerías de UI.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes de Supabase; sin prebuild agregado. No se infiere mejora del tiempo de build.

No se ejecutaron E2E, Playwright, navegador, autenticaciones reales, escrituras de asistencia ni validaciones SQL contra producción. No se crearon cuentas ni se pidieron claves.

## Medición reproducible

`scripts/compare-checada-first-action.mjs` ejecuta la función real anterior y la integrada con el mismo doble toque antes de que React confirme un render. Cada versión tiene su propio contexto de mocks, restaurado al terminar.

| Medición sintética | Antes | Después |
| --- | ---: | ---: |
| Solicitudes GPS | 2 | 1 |
| POST de captura | 2 | 1 |
| Texto de progreso antes de resolver GPS | No | Sí |

Los dos casos del comparador pasan. Son conteos/observación del árbol React, no INP, LCP, CLS, milisegundos de respuesta, prueba de dispositivo real o garantía de deduplicación entre instancias/pestañas/dispositivos. No se afirma menor memoria ni menor JavaScript: se añaden estados/helpers para preservar datos.

```sh
git show f20385a:app/asistencia/checada.tsx > /tmp/garciloga-checada-before.tsx
node --experimental-strip-types scripts/compare-checada-first-action.mjs /tmp/garciloga-checada-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/checada-first-action.test.mjs tests/time-tracking-actor-binding-runtime.test.mjs tests/time-tracking-offline-queue.test.mjs tests/inicio-time-clock-widget.test.mjs tests/time-tracking-navigation.test.mjs tests/presence-shield-timecard-guard.test.mjs tests/time-tracking-engine.test.mjs tests/time-tracking-config.test.mjs tests/time-tracking-context-parallel.test.mjs tests/internal-time-tracking-navigation.test.mjs
```

## Riesgos, integración y avance

Web Locks serializa modificaciones locales entre pestañas donde está disponible; el fallback sin esa API no garantiza exclusión de escritura entre pestañas. La idempotencia del servidor por clientPunchId permanece, pero su efecto real en producción no se ejercitó. Una página desmontada puede terminar una solicitud pendiente: el actor esperado permite rechazar sesiones distintas en el servidor, sin prometer cancelación de transporte.

Una pestaña con una marca conservada solo en memoria debe permanecer abierta hasta guardarla o confirmarla. Las marcas legacy no se pierden ni se envían, pero requieren intervención mediante el flujo autorizado de corrección. QR vencido, fraude, permisos o contrato siguen pudiendo rechazar una operación; no se relajan para aparentar rapidez.

La extracción resuelve la compatibilidad del candidato #686 con main revisado, no declara fusionable/validado todo #677. No depende de sus migraciones nuevas. Quedan pendientes su integración completa y los controles globales previamente documentados. El código de cliente/API debe publicarse conjuntamente; aquí no se despliega ni se ejecuta SQL.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni producción. Rollback: revertir el commit del bloque; las claves v2 ya guardadas no deben borrarse. Tras volver al cliente anterior, esas claves no se sincronizan hasta recuperar el cliente v2; no se promete un rollback de datos automático.

Inventario anterior 30/42. Se añade y cierra la tarea 43, extracción e integración Clock/offline compatible con Presence Shield, diferente de la revisión documental original. Avance local **31/43 = 72,09%**; no equivale a porcentaje de despliegue o certificación de producción. No se agregan unidades por pruebas/diagnóstico ni se cuentan E2E.
