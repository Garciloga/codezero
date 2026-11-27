# Enterprise 860+ — avance verificable de 16 bloques

Fecha: 2026-11-26. PR #781. Este registro distingue código existente, integración y certificación. No expresa porcentajes de desarrollo mientras no haya una medición por criterios de aceptación de cada bloque; `ND` significa **no determinado**, no 0 %. Un bloque termina solo al conectar interfaz, API, lógica, persistencia, permisos y pruebas pertinentes. Ningún bloque se declara terminado en esta revisión.

| Bloque | % desarrollo | Evidencia existente e integrada | Pendiente principal | Pruebas |
| --- | --- | --- | --- | --- |
| 1. Altas masivas | ND | Importación XLSX/CSV, vista previa, staging e invitaciones existentes; contexto de duplicados paginado | >500 filas, identidad sin correo, expediente, lotes y reactivación | TypeScript PASS; operaciones 18 PASS; QA NOT RUN |
| 2. Bajas masivas | ND | Baja individual, baja programada y motores candidatos de vista previa/RPC | Migración local, UI masiva, ejecución y recibos transaccionales | PASS 28 pruebas focales compartidas con bloque 6; DB NOT RUN |
| 3. Licencias reutilizables | ND | Cupos, invitaciones y reasignación existentes; listado de personas paginado a 50 | Cómputo de fichas sin cuenta, concurrencia y ocupación histórica | TypeScript PASS; QA NOT RUN |
| 4. Recontratación | ND | Expedientes e historial laboral existentes por revisar | Flujo de reactivación y nuevos periodos sin privilegios heredados | NOT RUN |
| 5. Personal sin correo | ND | `tt_employees` admite `user_id` nulo y hay modo quiosco | Identidad, licenciamiento y alta sin correo integrados | NOT RUN |
| 6. Geolocalización multifrente | ND | Presence Shield y motores candidatos de política/lectura/verificación | Migración, API, configuración y autorización de centros | PASS pruebas focales; DB/QA NOT RUN |
| 7. Transferencias | ND | Asignaciones y sucursales existentes por revisar | Flujos temporal, permanente y masivo; historial inmutable | NOT RUN |
| 8. Rotación | ND | `rotation-metrics.mjs` candidato | Dashboard, consultas autorizadas y fórmulas visibles | NOT RUN integral |
| 9. Asistencia Enterprise | ND | PR #781 contiene Clock In atómico, reportes y cola offline; rediseño #814 conservado | Operaciones restantes transaccionales y QA 24/7 | TypeScript PASS; QA integral NOT RUN |
| 10. Reportes | ND | XLSX/PDF/CSV y cola asíncrona existentes en #781 | Filtros, descargas y exportación completa con roles reales | NOT RUN integral |
| 11. Pocket y Clásico | ND | Pantallas actuales conservadas | Revisión completa de perfiles y políticas | NOT RUN |
| 12. Diseño y UX | ND | `main` reconciliado; rediseños #814 y posteriores conservados | Certificación responsiva y accesibilidad de nuevas pantallas | NOT RUN |
| 13. Seguridad | ND | Autorización y RLS existentes por revisar; ningún SQL remoto ejecutado | Matriz de roles, concurrencia, revocación y aislamiento E2E | NOT RUN integral |
| 14. Escalabilidad | ND | Reportes por cola; licencias pagina miembros en servidor; vista previa de importación lee todo el contexto por páginas de 500 y falla ante recuentos cambiantes | Cargas 860–5000, procesamiento de archivos grandes, exportación y picos medidos | TypeScript PASS; carga NOT RUN |
| 15. Nara IA | ND | Guías actuales; pregunta sobre paginación de licencias agregada; guía de asistencia consolidada a seis preguntas | Guías de cada flujo cuando quede implementado | PASS 17 pruebas de guías, preguntas y cobertura |
| 16. Certificación | ND | TypeScript y pruebas focales ejecutadas | Build, SQL/RLS, QA web/móvil/Android y escenario sintético 860 | NOT RUN integral |

## Evidencia de esta actualización

- Base de #781: `7e78f007c`; `main` reconciliado en `224821a90`, preservando el rediseño ya fusionado. PR #784 sigue separado y debe revisarse al tocar importación o licencias.
- `npx tsc --noEmit`: PASS después de reconciliar y después del cambio de paginación.
- 28 pruebas focales de bajas y Presence Shield: PASS; prueban motores, no integración de interfaz, API y base.
- Nara: 17/17 pruebas PASS. La guía `asistencia-del-equipo` quedó en seis preguntas sin perder las respuestas; la prueba de cobertura usa `fileURLToPath` para funcionar en Windows.
- Supabase CLI 3.4.0 disponible vía `npx`; Docker local no disponible. No se creó ni aplicó una migración y no hubo cambios en Stripe Live, merge a `main` ni despliegue.

## Criterio para actualizar porcentajes

Para cada bloque, definir una lista de entregables observables de interfaz, API, lógica, persistencia, autorización y pruebas. El porcentaje de desarrollo será `entregables terminados / entregables definidos × 100`, y se registrará solo cuando el alcance de ese bloque esté desglosado y auditado. La certificación se informará aparte como PASS, FAIL o NOT RUN con evidencia.
