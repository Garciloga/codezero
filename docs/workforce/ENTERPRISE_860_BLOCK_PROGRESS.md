# Enterprise 860+ — avance verificable de 16 bloques

Fecha: 2026-11-27. PR #781. Los porcentajes son **estimaciones conservadoras de desarrollo integrado**, no certificaciones de producción. Cada bloque tiene cinco entregables observables de igual peso (20 % cada uno). Solo cuenta un entregable cuando la capacidad indicada existe en el repositorio y está conectada al flujo; motores candidatos, pantallas aisladas y pruebas sintéticas no completan por sí solos un entregable. Lo parcial no suma. Los cinco criterios de cada bloque y los cumplidos se detallan abajo. QA se informa por separado.

## Estado de la rama al 27 de noviembre de 2026

- Rama de trabajo y entrega: `nara/attendance-enterprise-800`, PR [#781](https://github.com/Garciloga/codezero/pull/781). Último cambio funcional verificado: `1b357745e` (guarda de baja frente a jornada abierta). `main` se consultó en `c6e9a85c8`; la rama ya integra ese commit. Los porcentajes de la tabla son el estado vigente; los resultados más antiguos del registro de evidencia son hitos históricos, no una certificación acumulada.
- Alta: Excel/CSV con vista previa y reporte hasta 5000 filas en diez lotes de 500. Baja: selección, importación Excel/CSV, RPC atómica, recibos e historial paginado. Las migraciones locales son `20261127065117_company_bulk_departures_atomic.sql` y `20261127160846_company_offboard_attendance_guard.sql`.
- La baja rechaza jornadas abiertas y desactiva la ficha de asistencia vinculada. Los fichajes nuevos de una persona inactiva se rechazan. Una marca offline que nunca llegó al servidor permanece en el navegador y requiere todavía una vía supervisada de recuperación; por ello Bajas sigue en 80 %.
- Última validación funcional: PGlite 17/17 PASS (esquema sintético mínimo de asistencia), 19/19 pruebas focales de bajas PASS, Nara 17/17 PASS, `npx tsc --noEmit` PASS y `npx next build` PASS tras generar catálogos con `node scripts/localization-sections.mjs`. Prueba con esquema completo de producción, concurrencia real, QA remota por rol y Android: **NOT RUN**.
- Las migraciones no se han aplicado a la base remota. No hubo merge a `main`, despliegue ni cambios en Stripe Live. La certificación operativa de 860 personas sigue pendiente.

| Bloque | % desarrollo | Evidencia existente e integrada | Pendiente principal | Pruebas |
| --- | --- | --- | --- | --- |
| 1. Altas masivas | 40 % (2/5) | XLSX/CSV con vista previa y reporte; hasta 5000 filas mediante lotes de 500 con recibos repetibles y progreso; columnas/celdas excesivas se rechazan | Identidad sin correo, asignaciones completas, reactivación e historial | TypeScript PASS; lotes 7 PASS; SQL local 860 PASS; QA remota NOT RUN |
| 2. Bajas masivas | 80 % (4/5) | Baja individual/programada; selección de hasta 50; Excel/CSV de hasta 100; RPC atómica; auditoría por fila, historial paginado y descarga CSV; guardas locales de jornada abierta | Recuperación supervisada de marcas offline pendientes; aplicar migraciones tras revisión | TypeScript PASS; 19 pruebas focales PASS; SQL local 17/17 PASS; QA remota NOT RUN |
| 3. Licencias reutilizables | 40 % (2/5) | Contadores de cupos; liberación/reasignación y listas paginadas | Reserva y reactivación integral, fichas sin cuenta, concurrencia e historial | TypeScript PASS; QA NOT RUN |
| 4. Recontratación | 0 % (0/5) | Hay expediente histórico, sin flujo de recontratación verificado | Identificación, expediente, periodo nuevo, permisos y auditoría | NOT RUN |
| 5. Personal sin correo | 20 % (1/5) | Ficha `tt_employees` sin `user_id` y número único por organización | Alta masiva, quiosco individual seguro, vinculación y cupos | NOT RUN integral |
| 6. Geolocalización multifrente | 20 % (1/5) | Presence Shield legado comprueba GPS, precisión, geocerca y QR | Políticas jerárquicas, centros múltiples, SQL, API server-side e historial | Motores focales PASS; DB/QA NOT RUN |
| 7. Transferencias | 0 % (0/5) | Sucursales y asignaciones base, sin flujo de transferencias verificado | Individual, masiva, temporal, historial y aprobación | NOT RUN |
| 8. Rotación | 20 % (1/5) | Motor puro `rotation-metrics.mjs` con pruebas | Consulta, dashboard, filtros, comparativas y fórmulas visibles | Motor focal PASS; integración NOT RUN |
| 9. Asistencia Enterprise | 60 % (3/5) | Captura y sesiones básicas; turnos/extra; reportes y tablero existentes | Transacciones de todas las marcas y recuperación offline integral | TypeScript PASS; QA 24/7 NOT RUN |
| 10. Reportes | 40 % (2/5) | CSV/XLSX/PDF; generación asíncrona por partes | Filtros completos, acceso y descargas en QA, carga 5000 y privacidad certificada | QA integral NOT RUN |
| 11. Pocket y Clásico | 40 % (2/5) | Fichaje personal y administración clásica existentes | Movilidad multifrente, altas/bajas/rotación por perfil y QA móvil | NOT RUN integral |
| 12. Diseño y UX | 40 % (2/5) | Identidad visual existente y rediseños de `main` conservados | Acciones masivas, accesibilidad y QA responsiva de los nuevos flujos | NOT RUN integral |
| 13. Seguridad | 40 % (2/5) | RLS base y autorización del servidor existentes | Matriz completa de roles, revocación, concurrencia y retención verificadas | QA integral NOT RUN |
| 14. Escalabilidad | 40 % (2/5) | Paginación de licencias y contexto de importación; archivo de 5000 filas dividido en diez lotes | Concurrencia, exportación completa y benchmarks E2E | TypeScript PASS; prueba sintética 5000 PASS; DB/QA NOT RUN |
| 15. Nara IA | 60 % (3/5) | Guías públicas de altas y bajas masivas, con cobertura de preguntas/rutas probada | Guías de presencia/transferencias/rotación, Pocket/Clásico y revisión integral | 17 pruebas PASS |
| 16. Certificación | 40 % (2/5) | TypeScript y pruebas focales PASS; build optimizado de Next PASS | SQL/RLS/concurrencia integral, QA por rol, escenario 860 y Android | Integral NOT RUN |

## Evidencia de esta actualización

- Base de #781: `7e78f007c`; `main` reconciliado en `224821a90`, preservando el rediseño ya fusionado. PR #784 sigue separado y debe revisarse al tocar importación o licencias.
- `npx tsc --noEmit`: PASS después de reconciliar y después del cambio de paginación.
- 28 pruebas focales de bajas y Presence Shield: PASS; prueban motores, no integración de interfaz, API y base.
- Nara: 17/17 pruebas PASS. La guía `asistencia-del-equipo` quedó en seis preguntas sin perder las respuestas; la prueba de cobertura usa `fileURLToPath` para funcionar en Windows.
- La importación de 5000 filas reusa `stage_company_import` sin cambiar su límite transaccional de 500. La solicitud derivada y la huella del lote permiten repetir una respuesta ambigua; cada solicitud vuelve a validar el archivo y el contexto. El reporte XLSX puede incluir todos los errores. No se envían correos ni se reservan cupos al guardar.
- Pruebas de esta ampliación: 34/34 de operaciones, lotes, endurecimiento y renovaciones PASS; 17/17 de Nara PASS; TypeScript PASS. PGlite ejecutó `stage_company_import` para 860 identidades sintéticas en dos lotes: 13/13 comprobaciones del bloque de soporte PASS, incluidas repetición y cupos invariantes. QA remota, concurrencia y carga de 5000: NOT RUN.
- `npx next build`: PASS después de generar los catálogos de localización con `node scripts/localization-sections.mjs`; la primera ejecución directa sin esos artefactos locales falló por módulos ausentes. El generador actualizó `docs/localization-section-sizes.json` y los catálogos ignorados por Git.
- Supabase CLI 3.4.0 disponible vía `npx`; Docker local no disponible. No hubo cambios en Stripe Live, merge a `main` ni despliegue.
- Se reconcilió `main` hasta `b512a038b` y se creó la migración local `20261127065117_company_bulk_departures_atomic.sql` con Supabase CLI. No se aplicó a una base remota. PGlite ejecutó esa migración en un entorno desechable: 15/15 comprobaciones PASS, incluidas dos bajas atómicas, recibo repetible, rechazo sin baja parcial y denegación a roles de cliente. TypeScript PASS; guía de Nara: 17/17 PASS; build de Next PASS. La UI selecciona hasta 50 personas de la página visible y confirma con vista previa. QA remota: NOT RUN.
- Se reconcilió `main` hasta `a22e2ea92` sin conflictos. Excel/CSV de bajas usa el lector existente con plantilla, límite de 100 filas, resolución de correo limitada a miembros activos de la empresa, detección de duplicados, errores por fila y descarga CSV; comparte vista previa y RPC atómica con la selección manual. 13/13 pruebas focales PASS, Nara 17/17 PASS, TypeScript PASS y build de Next PASS. QA remota: NOT RUN.
- Se reconcilió `main` hasta `c6e9a85c8`; el conflicto del importador de altas se resolvió conservando `FileDrop` y el límite de 6 MB/5000 filas de esta rama. El historial de bajas consulta 50 recibos por página, con orden estable e índice por organización/fecha, y descarga CSV desde una ruta autorizada. Nara 17/17 PASS; SQL local 15/15 PASS; TypeScript y build de Next PASS. QA remota: NOT RUN.
- Se añadió la migración local `20261127160846_company_offboard_attendance_guard.sql` con Supabase CLI. Amplía el procedimiento único de baja: una jornada abierta rechaza toda la operación; si se confirma, desactiva la ficha de asistencia vinculada. El disparador de nuevas jornadas bloquea fichajes con ficha o membresía inactiva y se sincroniza con el bloqueo de la baja. El lote muestra el conflicto por fila; el cliente conserva marcas offline sin confirmación y orienta a RH. PGlite 17/17 PASS, incluidas bajas masiva e individual; pruebas focales 19/19 PASS, Nara 17/17 PASS, TypeScript PASS y build de Next PASS. La recuperación supervisada de las marcas locales sigue pendiente; no se aplicó SQL remoto.

## Cinco criterios por bloque

1. Altas: (1) archivo y vista previa; (2) >500 por lote sin truncar; (3) identidad sin correo y expediente; (4) asignación completa y cupos; (5) reactivación e historial laboral. **Cumplidos: 1–2.** Los reintentos del staging ya están en el criterio 2; falta QA de base.
2. Bajas: (1) baja individual/programada; (2) selección e importación masiva; (3) transacción atómica; (4) revocación y pendientes offline; (5) auditoría, recibos y descarga. **Cumplidos: 1–3 y 5.** La revocación y el bloqueo de jornadas están integrados, pero falta una vía supervisada para marcas offline locales; el criterio 4 sigue parcial. Las migraciones aún no se aplican remotamente.
3. Licencias: (1) contratado/usado/disponible; (2) liberación/reasignación; (3) invitaciones y reservas con reactivación; (4) fichas sin cuenta y capacidad transaccional; (5) historial. **Cumplidos: 1–2.**
4. Recontratación: (1) identificar exempleado; (2) recuperar expediente; (3) nuevo periodo; (4) permisos mínimos; (5) auditoría. **Ninguno completo.**
5. Sin correo: (1) ficha y número único; (2) alta masiva; (3) quiosco con identificación individual; (4) vinculación posterior; (5) licencia contractual. **Cumplido: 1.**
6. Presencia: (1) verificador GPS/QR; (2) políticas jerárquicas; (3) centros múltiples y temporales; (4) API y migración; (5) historial y QA antifraude. **Cumplido: 1.**
7. Transferencias: (1) individual; (2) masiva; (3) temporal/permanente; (4) historial inmutable de centros; (5) aprobación y auditoría. **Ninguno completo.**
8. Rotación: (1) motor de cálculo; (2) consulta persistida; (3) tablero ejecutivo; (4) desglose y comparativas; (5) fórmulas y datos faltantes visibles. **Cumplido: 1.**
9. Asistencia: (1) fichaje y sesiones; (2) turnos/extra; (3) tablero/reportes; (4) todas las marcas transaccionales; (5) offline integral y QA 24/7. **Cumplidos: 1–3.**
10. Reportes: (1) formatos; (2) cola asíncrona; (3) todos los filtros históricos; (4) autorización/descarga probada con roles; (5) escala y privacidad certificadas. **Cumplidos: 1–2.**
11. Perfiles: (1) fichaje Pocket; (2) administración Clásico; (3) movilidad y políticas por perfil; (4) operaciones de personal completas; (5) QA móvil. **Cumplidos: 1–2.**
12. UX: (1) sistema visual; (2) avances de `main` conservados; (3) acciones empresariales; (4) accesibilidad; (5) QA responsiva. **Cumplidos: 1–2.**
13. Seguridad: (1) RLS base; (2) autorización server-side base; (3) todos los roles; (4) revocación y concurrencia; (5) auditoría/retención probadas. **Cumplidos: 1–2.**
14. Escala: (1) lecturas paginadas; (2) importación >500; (3) concurrencia; (4) exportación 5000; (5) benchmarks E2E. **Cumplidos: 1–2.**
15. Nara: (1) guías existentes; (2) cobertura de rutas/preguntas probada; (3) nuevas altas/bajas; (4) presencia/transferencias/rotación; (5) Pocket/Clásico y revisión final. **Cumplidos: 1–3.**
16. Certificación: (1) TypeScript y pruebas focales; (2) build; (3) SQL/RLS/concurrencia; (4) QA por rol y perfil; (5) escenario 860/Android. **Cumplidos: 1–2.**

Porcentaje = criterios completos ÷ 5 × 100. Un porcentaje de 0 % significa que ninguno de los cinco entregables está integrado y verificado; puede existir código parcial. Estos porcentajes cambian solo con evidencia de código y pruebas, no con trabajo planeado.
