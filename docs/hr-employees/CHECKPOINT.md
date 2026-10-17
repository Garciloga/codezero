# GARCILOGA · Frente 2 · Checkpoint actualizado 2026-10-16

## Rama y fronteras

- Rama única: workstream/hr-employees.
- Base comprobada: 378612cc76ad6ca82f89439678fc6d44ae19d401 (implementación previa PR #74 con directorio y CSV de exportación).
- Comparación de GitHub contra esa base: 20 rutas modificadas, **todas** propiedad de HR. Cero archivos compartidos/ajenos editados.
- Sin merges, despliegues, modificaciones de main, Supabase QA compartido/producción, Stripe, SMTP o implementación de Auth.

## Funcionalidad en código (aún no certificada end-to-end)

- lib/hr-employees/domain.ts: expediente, creación individual, movimientos versionados, estados, baja/reactivación, auditoría, CSV de importación con límite corregido a 2,000, solicitudes de invitación y eventos de liberación de licencia al renovar.
- lib/hr-employees/xlsx.ts: validación y previsualización de primera hoja XLSX, topes contra ZIP bomb y rechazo de fórmulas.
- lib/hr-employees/invitations.ts: contrato de Identidad con recibos de solicitudes idempotentes y dobles de prueba; no transporta correos.
- app/api/hr-employees/[organizationId]/preview: previsualización protegida de CSV/XLSX.
- app/api/hr-employees/[organizationId]/import: confirmación de lote completo vía RPC transaccional, validación renovada y rechazo de duplicados.
- app/api/hr-employees/[organizationId]/employees: listado paginado y alta individual.
- app/api/hr-employees/[organizationId]/employees/[employeeId]: detalle, historial paginado, edición, baja y reactivación mediante RPC.
- app/api/hr-employees/[organizationId]/invitations: intenciones individuales o masivas, **no** envío real.
- app/api/hr-employees/[organizationId]/reports: agregados de plantilla, departamentos, movimientos y liberaciones previstas, sin cálculo económico.
- app/teams/[organizationId]/hr: página y componente de gestión con formularios, previsualización, importación, edición, bajas, intenciones, reportes e historial.

## Persistencia diseñada, NO aplicada

- docs/hr-employees/20261016_hr_records.DRAFT.sql: tablas HR, aislamiento RLS, historial, eventos de licencias y primeras RPCs.
- docs/hr-employees/20261016_hr_workflows.DRAFT.sql: importación atómica, edición optimista, invocación de intenciones, protección de historial y reportes.
- **Los archivos DRAFT no están en supabase/migrations y no han sido ejecutados en ningún proyecto**. Las rutas dependen de esas RPCs y actualmente no están habilitadas en entornos reales.
- Exigen revisión técnica de SQL por 2 empresas, concurrencia, RLS, permisos y estados antes de considerar el uso de datos reales. Los estados HR y la baja NO revocan membresías de Identidad hasta integración posterior aprobada. Las licencias NO se descuentan ni facturan desde HR.

## Pruebas creadas y estado de ejecución

- tests/hr-employees-domain.test.mjs: perfiles, concurrencia optimista, aislamiento, duplicados, bajas, reactivación, historial y eventos.
- tests/hr-employees-xlsx.test.mjs: archivos Excel sintéticos, duplicados, fórmulas y ZIP inválido.
- tests/hr-employees-invitations.test.mjs: intercambio falso con Identidad, contratos y denegaciones.
- tests/hr-employees-acceptance.test.mjs: 2,000 filas exactas vs 2,001, guards de rutas y separación de SQL.
- scripts/hr-employees-db-check.mjs: PostgreSQL desechable PGlite con fixtures de dos organizaciones, RLS, importación transaccional y eventos.
- .github/workflows/hr-employees-isolated-qa.yml: Node tests, PGlite y typecheck solo en rama HR.
- Verificación de repositorio mediante GitHub API: TODOS los 20 archivos modificados desde la base pertenecen a rutas exclusivas de HR.
- GitHub Actions más reciente revisado: https://github.com/Garciloga/codezero/actions/runs/38932228775 falló **antes de asignar runner; cero pasos ejecutados**. No se puede afirmar test PASS, PGlite PASS ni TypeScript PASS. Reexaminar la corrida sobre HEAD posterior.
- No hay validación de SQL contra un PostgreSQL real ni QA E2E/Android. **Frente incompleto**.

## Siguiente ciclo (sin repetir entregables)

1. Resolver disponibilidad del runner o usar test local aislado; ejecutar pruebas exactas de Node, PGlite y TypeScript, corregir errores reales y anotar SHA.
2. Corregir SQL sobre la evidencia de ejecución: rollback atómico, permisos cross-tenant, indexación y concurrencia.
3. Probar previsualización/importación y todas las rutas de empleado con sesiones reales sintéticas en sandbox aislado (no Supabase QA compartido sin coordinación).
4. Validar flujos de UI/a11y y archivos XLSX reales sin exponer datos personales.
5. Formalizar y probar contratos de aceptación/activación con Identidad y señales de renovación con Facturación; no desarrollar código de esos frentes.
6. Auditar los recorridos completos, incluidos lectura de historial tras baja, duplicados, roles sin permiso y reintentos.

**Regla permanente:** ante «Continúa», leer este checkpoint y HEAD real de workstream/hr-employees, continuar únicamente HR. No escribir exactamente «terminado» hasta certificar 100% con pruebas funcionales e integraciones reales o simuladas según el contrato acordado.


## Ciclo siguiente — exportaciones HR y verificación local (16/oct/2026)

Se añadió exclusivamente en la rama HR:
- lib/hr-employees/reporting.ts: serialización CSV de plantilla y movimientos, saneamiento de fórmulas, máximo 10,000 registros, paginación de 500 en 500, rechazo de datos parciales, cambio de conteo y filas duplicadas entre páginas.
- app/api/hr-employees/[organizationId]/export/route.ts: acceso owner/admin con organización y sandbox comprobados, filtros tenant-scoped, encabezados de archivo privado/no-store, sin llamar Stripe, Auth ni servicios de otros frentes.
- tests/hr-employees-reporting.test.mjs: casos de inyección en CSV, paginación, error de base, conteos inconsistentes, duplicados y aislamiento de endpoint.
- app/teams/[organizationId]/hr/hr-workspace.tsx: enlaces de exportación para ambos informes.
- Corrección de estrechamiento de tipo del conteo nullable antes de comparar páginas.

**Pruebas realmente ejecutadas fuera de GitHub Actions:** se materializó una copia exacta del blob de reporting.ts; la comparación con git hash-object devolvió SHA 02d74aca037144b0e98b5d937aa316e41cf8b057, idéntica a la registrada por GitHub. El compilador local TypeScript ejecutó tsc --strict --noEmit --skipLibCheck --target ES2022 --lib ES2022,DOM para este archivo y terminó con salida vacía / código cero. Node 22 ejecutó el archivo real con --experimental-strip-types y ocho comprobaciones de CSV, paginación, duplicados y fallos cerrados: 8/8 PASS. Adicionalmente, una comprobación aislada sobre JavaScript sin anotaciones derivado del mismo archivo: 7/7 PASS. **No equivale a npm test, typecheck global ni QA de Next/PostgreSQL.**

Los dos SQL existentes continúan como borradores no aplicados. No se actualizó identidad ni facturación. La entrega de invitaciones verificadas y el vínculo de bajas con el estado de acceso y los cobros siguen bloqueados por contratos externos. Los informes CSV están limitados a 10,000 filas: si la plantilla excede ese umbral, devuelven error explícito en lugar de datos truncados. La paginación con conteo e ID reduce incoherencias, pero no garantiza un snapshot transaccional si ocurren ediciones simultáneas.

**Siguiente ciclo:** validar tipos del resto del módulo y pruebas completas cuando sea posible; ejecutar PGlite contra SQL aislado y corregir resultados reales; verificar rutas con autenticación simulada/roles; revisión de accesibilidad y contratos interfrentes. Ante «Continúa», recuperar HEAD y este checkpoint; no repetir la exportación implementada.


## Ciclo de continuación — integridad SQL, importaciones y señales de ciclo laboral

**Cambios guardados únicamente en workstream/hr-employees:**

- Se encontró corrupción real previa en DOS borradores de SQL: el esquema tenía 4 segmentos COMMIT y funciones duplicadas; los workflows también tenían 4 bloques COMMIT y expresiones de fecha truncadas por sustituciones de texto. Esto habría impedido ejecutar la base de datos. Se reconstruyó el esquema desde su primer segmento y el workflow desde el commit limpio af42e4f82c16dc83be77135269d0b2aa0f68d4c9, preservando el informe HR posterior. Ahora cada borrador tiene UN SOLO COMMIT y las expresiones regulares de código/correo/fecha están completas.
- hr_employee_events tiene unique(organization_id, employee_id, id) y las tablas hr_license_events y hr_invitation_intents usan claves foráneas de tres columnas hacia el evento del mismo empleado y empresa, además de la referencia al empleado.
- tests/hr-employees-sql-draft-integrity.test.mjs cubre duplicación de funciones/transacciones, regex completo y relaciones cruzadas; se ejecutaron 3 comprobaciones estructurales usando contenido exactamente obtenido de GitHub (3/3 PASS). NO valida SQL ejecutado por PostgreSQL.
- lib/hr-employees/lifecycle-contract.ts: contratos de petición de suspensión, revisión tras reactivación y señales release_at_renewal/cancel_release, sin ejecutar Auth, cobros, correo o licencias. Una baja obsoleta se descarta si ya existe reactivación de versión superior. tests/hr-employees-lifecycle.test.mjs con casos de organización cruzada, replay y versiones.
- app/api/hr-employees/[organizationId]/lifecycle/route.ts: vista protegida, paginada y solo lectura de eventos actuales/obsoletos; rechaza relaciones faltantes, nunca entrega ni consume los eventos. tests/hr-employees-lifecycle-preview.test.mjs más acceso visual desde app/teams/[organizationId]/hr/hr-workspace.tsx. El usuario no ve datos de identidad vinculados en la respuesta.
- Un smoke test de 8 escenarios ejecutó la lógica extraída del blob de GitHub de lifecycle-contract.ts, quitando anotaciones TypeScript (8/8 PASS). NO equivale a compilación TS ni suite de Node completa.
- lib/hr-employees/xlsx.ts valida ahora CRC32 de los ZIP/XLSX y rechaza fórmulas con prefijo XML y celdas formula self-closing; sus fixtures sintéticos de tests/hr-employees-xlsx.test.mjs se actualizaron para tener CRC válido, más regresiones adversariales. PENDIENTE ejecutarlas.
- lib/hr-employees/domain.ts: rollback del lote en memoria si falla generación de IDs; la creación individual prepara ID de auditoría ANTES de mutar para evitar expedientes sin registro. tests/hr-employees-domain.test.mjs incorpora generador adversarial, colisión y fallo inyectado. PENDIENTE ejecutar suites Node.
- tests/hr-employees-acceptance.test.mjs incluye ahora guardias de los nuevos endpoints.
- No se tocaron migraciones activas, producción, Supabase QA compartido, autenticación, Stripe, otros frentes ni archivos compartidos.

**Pruebas/estado real:** GitHub Actions venía fallando antes de asignar runner, con cero pasos; comprobar la última ejecución sobre la SHA exacta. Los borradores SQL reparados todavía NO han sido aplicados ni validados en PGlite/PostgreSQL desechable. Todos los contratos hacia Identidad y Facturación son señales/dobles de prueba, no integraciones reales. No declarar el frente terminado.

**Siguientes prioridades:** 1) ejecutar Node/TypeScript y PGlite aislado, resolver fallos; 2) probar concurrencia/RLS 2 empresas; 3) completar contrato de aceptación verificada con Identidad y contrato de bajas que no afecte a otras empresas; 4) UI E2E real/Android y pruebas de XLSX genuinos; 5) checklist completo de permisos, histórico, licencias y exportaciones. Ante «Continúa», leer este checkpoint y HEAD antes de desarrollar; no repetir ni modificar otros dominios.

## Ciclo 16/oct/2026: aceptación de Identidad verificada y atomicidad en memoria

- Rama aislada workstream/hr-employees. No merges, despliegues ni modificaciones de Supabase/Stripe/Auth.
- lib/hr-employees/domain.ts: markInvitationAccepted ahora exige comprobante completo, versionado, vinculado a empresa/empleado/correo y solicitud de invitación, validado por un callback de Identidad; sin callback, rechaza todas las confirmaciones.
- Se añadió atomic() con rollback de cambios de expedientes, historial y eventos de licencias si falla un ID durante edición, aceptación, solicitud masiva, baja, reactivación o activación.
- lib/hr-employees/invitations.ts: rechaza UUID inválidos, identificadores de empleado duplicados y correos no canónicos antes del handoff con Identidad.
- Tests adicionales en tests/hr-employees-domain.test.mjs y tests/hr-employees-invitations.test.mjs para comprobantes falsos, cruce de empresas, versiones caducadas y fallos inyectados de auditoría.
- Verificación puntual mediante cuerpo de markInvitationAccepted obtenido del commit de GitHub con dependencias simuladas: 8/8 comprobaciones aprobadas. No es la suite de Node ni typecheck.
- GitHub Actions sigue sin asignar runner: la última ejecución sobre el HEAD previo terminó en failure antes de cualquier paso.

Pendientes prioritarios: ejecutar suite real, solucionar defectos de los nuevos tests, ejecutar borradores SQL con PGlite aislado, probar RLS/concurrencia entre empresas, validar el contrato con el dueño de Identidad sin aceptar tokens construidos por personal de HR, E2E móvil.
Ante Continúa continuar solo Frente 2 a partir del HEAD y checkpoint; nunca declarar terminado sin evidencia integral.

## Continuación 2026-10-16 — aislamiento de bloqueos, correo de Identidad y último ciclo laboral

- DRAFT SQL `20261016_hr_workflows.DRAFT.sql`: importaciones y solicitudes de invitación usan bloqueos de transacción `pg_catalog.pg_advisory_xact_lock` en espacio `garciloga:hr:` por empresa, sin `FOR UPDATE` sobre la tabla compartida `organizations`. Solo BORRADOR, sin ejecución ni migrations.
- Ediciones de correo: tras `invitation_status=requested/accepted` la capa de dominio `lib/hr-employees/domain.ts` y la RPC `hr_update_employee` rechazan cambios de email con `HR_IDENTITY_EMAIL_LOCKED`; la UI deshabilita correo y explica la coordinación necesaria con Identidad. Antes de solicitar la invitación se permite editar correo.
- `lib/hr-employees/lifecycle-contract.ts`: la vigencia de baja/reactivación se mide con `latestLifecycleVersion` y estado de empleado. Esto preserva `cancel_release` de una reactivación válida aunque haya una edición de puesto posterior; los cambios laborales ordinarios no reactivan señales antiguas. Si no se aporta versión de transición, el comportamiento conservador original descarta señales tras ediciones posteriores.
- `docs/hr-employees/20261016_hr_workflows.DRAFT.sql`: RPC solo lectura y tenant-scoped `hr_latest_lifecycle_versions(org,employeeIds)` por lotes <= 50; `docs/hr-employees/20261016_hr_records.DRAFT.sql`: índice parcial en última transición. `app/api/hr-employees/[organizationId]/lifecycle/route.ts` exige el resultado y falla cerrado si faltan datos.
- Tests ampliados `tests/hr-employees-domain.test.mjs`, `tests/hr-employees-lifecycle.test.mjs`, `tests/hr-employees-sql-draft-integrity.test.mjs`, y fixture `scripts/hr-employees-db-check.mjs` preparado para PGlite.
- Evidencia ejecutada: 5 comprobaciones estructurales del SQL pasaron sobre los blobs GH de entonces; cinco casos puntuales del contrato de ciclo laboral extraído de GitHub pasaron con dependencias simuladas. No afirmar que se ejecutaron PGlite, tests Node del repo ni `npm run typecheck`. Los borradores SQL siguen SIN APLICAR.
- La suite completa continúa bloqueada por GitHub Actions que reporta failure sin runner asignado y 0 pasos; comprobar estado actualizado. Prohibidos merges, despliegues y escrituras en QA/producción no coordinadas.

SIGUIENTE CICLO: obtener pruebas reales Node y PGlite; ejecutar `tsc` global; resolver la integración de aceptación verificada exclusivamente por contrato con Identidad, testear concurrencia multiempresa y navegación móvil; no duplicar exportaciones ni volver a tocar otros frentes.

## Ciclo adicional: privacidad de importaciones e integración verificada de Identidad

- Rama exclusiva: workstream/hr-employees. Sin merges, despliegues, cambios de producción ni ejecución de SQL en entornos compartidos.
- Vista previa `app/api/hr-employees/[organizationId]/preview/route.ts`: no retorna el archivo completo ni los datos de los hasta 2,000 expedientes; responde con `total`, `validCount`, muestra de 10 códigos/nombres, errores y `canImport`. La confirmación revalida nuevamente el archivo íntegro contra los empleados existentes y ejecuta la RPC de importación transaccional.
- `app/teams/[organizationId]/hr/hr-workspace.tsx`: consume `validCount` y muestra limitada, sin mostrar por equivocación sólo el conteo de 10 cuando existen más empleados.
- `tests/hr-employees-preview-privacy.test.mjs`: 3 comprobaciones de contrato. Se evaluaron los 3 cuerpos de prueba sobre los blobs exactos obtenidos de GitHub y pasaron (3/3), en un arnés estático fuera de Node. NO se ejecutó la suite Node.
- `lib/hr-employees/xlsx.ts`: admite tres formas seguras y habituales de la relación de hoja (`worksheets/`, `xl/worksheets/`, `/xl/worksheets/`), conservando lista permitida y rechazo del recorrido fuera de ella; nuevas pruebas en `tests/hr-employees-xlsx.test.mjs`, ejecución completa pendiente.
- `docs/hr-employees/20261016_hr_verified_identity.DRAFT.sql`: nuevo contrato HR que recibe aceptación de Identidad sólo mediante privilegio `service_role`. Corrobora usuario de Supabase Auth y correo realmente confirmado, membresía activa de la empresa, intención original de invitación y expediente pendiente; registra activación con historial y es idempotente ante reintentos. NO crea Auth usuarios, invitaciones ni membresías, no manda correo ni toca Stripe. ES UN BORRADOR NO APLICADO.
- `scripts/hr-employees-db-check.mjs`: fixture PGlite extendido con usuario confirmado/no confirmado, controles de rol service_only, intentos fraudulentos de empresa/intención, reintento idempotente, transición de alta, baja y reactivación; necesita ejecutarse contra PGlite antes de certificación.
- `tests/hr-employees-verified-identity.test.mjs`: cuatro comprobaciones de contrato estático; las cuatro pasaron sobre blobs GitHub tras ajustar una detección de comentarios (4/4) antes de ampliar los escenarios negativos. Reejecutar pruebas sobre SHA final.

**Bloqueos reales:** GitHub Actions no asigna runner y termina con cero pasos; suite `node --test`, TypeScript global, PGlite/PostgreSQL y E2E/móvil NO verificados. La implementación de aceptación requiere que el propietario de Identidad invoque el contrato únicamente tras sus propias verificaciones. SQL de RH jamás aplicado ni desplegado.

**Siguientes pasos al recibir Continúa:** 1) recuperar HEAD y ejecución GitHub Actions; 2) validar PGlite/PostgreSQL real en entorno efímero aislado, permisos de RPC y esquema; 3) corregir TypeScript y suites Node completas; 4) E2E de plantilla, alta, importación real, baja, reportes y aislamiento cross-tenant; 5) coordinar sólo interfaces con Identidad y Facturación, sin editar sus módulos.

## Ciclo 16/oct/2026 — convergencia de solicitud de invitación entre SQL y dominio

- Hallazgo real: la implementación en memoria `requestInvitations` usaba el ID del evento de auditoría como `requestId`; las RPC SQL `hr_request_invitation_intents` devuelven el ID de `hr_invitation_intents`. Este desacuerdo podía hacer que Identidad rechazara comprobantes legítimos.
- `lib/hr-employees/domain.ts`: ahora crea un identificador independiente para la intención de invitación, lo conserva en el evento de auditoría como `data.requestId`, devuelve ese valor al consumidor y verifica que los comprobantes de Identidad se refieran a la intención (nunca al evento). Detecta colisiones entre IDs generados, incluidos IDs previos de intención.
- `tests/hr-employees-domain.test.mjs`: helpers actualizados para esa identidad de solicitud, prueba de rechazo del ID del evento, prueba de aceptación del ID correcto y ajuste de los contadores deterministas usados para inyectar fallos de auditoría y eventos de licencia.
- `tests/hr-employees-invitation-contract-alignment.test.mjs`: nuevos casos de coherencia entre ID de intención del motor, API y borradores SQL; aún no ejecutado por Node CI.
- Verificación realmente ejecutada en JS aislado sobre los cuerpos originales extraídos de GitHub para `uniqueGeneratedId`, `requestInvitations` y `markInvitationAccepted`, con dependencias inyectadas: 5/5 comprobaciones PASS (IDs distintos, ID auditable, rechazo del evento como solicitud, rechazo cross-tenant y aceptación de intención válida). NO equivale a toda la suite Node, typecheck ni E2E.
- La dependencia `@electric-sql/pglite` consta en devDependencies del repositorio. Sigue SIN ejecutarse PGlite/PostgreSQL: GitHub Actions no asigna runner; no modificar aplicaciones compartidas ni hacer despliegues para forzar pruebas.

Siguientes tareas: validar el SQL realmente con Postgres efímero, ejecutar la suite completa en un runner o entorno aislado, corregir fallos emergentes; completar E2E para importaciones, aceptación, bajas y reportes; coordinar contratos de identidad sin escribir en su dominio.

## Ciclo de continuación — colisiones de intención y libro inmutable

- Estado base leído: commit 58aee417288f9503f2fc1758e988581ccc263c7a, rama workstream/hr-employees, con runner de GH Actions sin pasos ejecutados.
- Hallazgo corregido: `requestInvitations` generaba el ID durable de intención ANTES del ID de auditoría. Si ambos devolvían el mismo UUID dentro del mismo lote, el chequeo de colisiones no distinguía esos identificadores aún no guardados. El método ahora crea primero el evento en la auditoría y después el UUID de intención; guarda la relación en `event.data.requestId` y el lote se revierte si el segundo ID colisiona. Conserva el orden transaccional usado por la RPC SQL.
- `tests/hr-employees-domain.test.mjs`: nueva prueba adversarial con secuencia de IDs que repite intencionalmente el UUID del evento como intención; exige error `HR_ID_COLLISION` sin cambios en empleado ni auditoría.
- `docs/hr-employees/20261016_hr_workflows.DRAFT.sql`: trigger `hr_invitation_intents_immutable` para impedir UPDATE y DELETE de intenciones, al igual que historia de empleados y eventos de licencias. El borrador NO está desplegado.
- `scripts/hr-employees-db-check.mjs`: nuevas aserciones para que PostgreSQL desechable rechace DELETE y UPDATE de intenciones. Son pruebas preparadas, NO ejecutadas contra PGlite.
- `tests/hr-employees-sql-draft-integrity.test.mjs`: test estructural de tres triggers de integridad. Se ejecutaron los siete cuerpos de pruebas estructurales contra contenido exacto de GitHub mediante un arnés aislado: 7/7 PASS, no equivale a ejecutar SQL real.
- Comprobación dirigida de las funciones originales `uniqueGeneratedId`, `requestInvitations` y `markInvitationAccepted`, con dependencias aisladas: 4/4 PASS; IDs distintos, colisión rechazada con rollback, evento no autorizado como intención, intención validada y aceptada. NO equivale a suite completa de Node ni prueba de integración con Identidad.
- No se tocaron otros frentes, migraciones activas, Stripe, Auth, entorno QA compartido ni producción.

Prioridad siguiente: disponer de runner o entorno PostgreSQL aislado para ejecutar realmente PGlite, la suite Node y typecheck global; corregir errores reales, realizar E2E de creación/invitación/importación/baja/reportes y verificar aislamiento multiempresa. No declarar terminado hasta evidencia completa.

## Continuación 16/oct/2026 — corrección verificable de fechas Excel e integridad ZIP

- Partiendo de la rama HR en `0a4376de528b50112d5dc47a952bfd74153cff6a`, sin merges ni operaciones sobre producción.
- `lib/hr-employees/xlsx.ts`: reparada fecha serial Excel 1900 antes de marzo (desfase previo de un día), rechazado serial 60 por representar el inexistente 1900-02-29 y habilitado serial cero en el sistema de fechas 1904. Ambos sistemas tienen límites superiores correctos para 9999-12-31.
- `tests/hr-employees-xlsx.test.mjs`: nuevas regresiones para fechas 1/59/60/61, máximo 1900, cero/uno/máximo 1904 y fuera de rango. Son pruebas almacenadas, ejecución Node completa pendiente.
- Comprobación aislada DIRECTA del bloque productivo de conversión de fecha obtenido de GitHub, ejecutado con Function y valores de frontera: **9/9 PASS**. No equivale a ejecutar archivo XLSX completo, suite Node ni TypeScript.
- `lib/hr-employees/xlsx.ts`: endurecida comprobación de coherencia del nombre de fichero entre encabezado local ZIP y directorio central para impedir sustitución silenciosa de una parte. Nuevo caso adversarial en `tests/hr-employees-xlsx.test.mjs`. Suite Node pendiente.
- Se consultaron ejecuciones GitHub Actions: job marcado fallido, runner vacío, cero pasos ejecutados. El endpoint de logs del trabajo devolvió BlobNotFound; no existen resultados de tests/PGlite/TypeScript en esos trabajos.
- Sin escrituras en Supabase QA compartido, sin despliegues Vercel, sin cambios de otros frentes ni merges. Los 3 SQL siguen siendo únicamente borradores.

SIGUIENTE: correr tests Node de archivos XLSX reales (comprimidos y con fechas), validar SQL mediante PGlite/Postgres desechable con RLS; corregir incidencias reales, ejecutar E2E multiempresa/móvil y contrastar contrato del módulo Identidad.

## Ciclo 16/oct/2026 — ZIP/XML defensivo y verificación de aceptación de Identidad contra QA real

- Rama de trabajo exclusiva `workstream/hr-employees`; iniciar desde `88fbeb5f560f49161edc2f611d436dd2f95847e1`. No se desplegó ni ejecutó SQL en QA o producción.
- ZIP: `lib/hr-employees/xlsx.ts` ahora rechaza discrepancias de bits de propósito general entre encabezado ZIP local y central, incluida inconsistencia de cifrado y bit UTF-8. Se añadieron pruebas adversariales en `tests/hr-employees-xlsx.test.mjs`.
- XML: por tratarse de un lector intencionalmente estricto basado en expresiones, rechaza comentarios XML y CDATA (además de entidades/DOCTYPE), para que no se interpreten filas de comentarios como empleados. Se añadieron tests de filas fantasmas. Ejecución puntual de regex de producción sobre ejemplos: cinco comprobaciones; tres comprobaciones estructurales adicionales 8/8 PASS. No se ejecutó la suite completa de archivos Excel.
- Se inspeccionó **únicamente metadata**, en modo lectura, del proyecto `garciloga-qa` de Supabase: existen `public.organizations`, `public.organization_memberships`, `public.profiles` y `public.organization_invitations` con columnas `id`, `organization_id`, `email`, `accepted_user_id`, `accepted_at`, `revoked_at`; aún no hay tablas `public.hr_*`. No se accedió a contenido de empleados ni se hizo escritura.
- Brecha cerrada en borrador SQL `20261016_hr_verified_identity.DRAFT.sql`: correo y membresía no demuestran por sí solos aceptación de la invitación. La función `service_role` ahora exige sexto argumento `p_identity_invitation` que corresponda a un registro de Identidad aceptado, mismo usuario/correo/empresa, no revocado, `accepted_at >= hr_invitation_intents.created_at`. Sigue sin enviar correos ni crear usuarios. Se registra `identityInvitationId` y `requestId` en el evento HR de activación; reintento solo idempotente si coinciden ambos identificadores y el usuario vinculado.
- Fixture `scripts/hr-employees-db-check.mjs` preparado para el nuevo contrato de seis argumentos, con entidad falsa `organization_invitations`, rechazo si no hay aceptación, invitación equivocada, revocada, aceptación anterior a la intención HR, email sin confirmar y usuario/empresa incorrectos. Es solo archivo de pruebas: aún no ejecutado contra PGlite/PostgreSQL.
- `tests/hr-employees-verified-identity.test.mjs`: 5/5 comprobaciones estructurales sobre los blobs GH del contrato de seis argumentos antes de añadir dos escenarios negativos más. Se revalidarán al cierre.
- Persisten los bloqueos: GitHub Actions reporta fallo sin runner y cero pasos; no existe certificación `node --test`, PGlite, typecheck o E2E. La integración futura requiere coordinación formal con el frente de Identidad para emitir su `identity_invitation.id`; no cambiar el código ni datos de ese frente desde RH.

SIGUIENTE: verificar tests estructurales actualizados, preparar paquete de handoff de Identidad en docs HR si hace falta, ejecutar Postgres efímero cuando haya runner y después E2E. Mantener borradores sin aplicar, aislamiento y 0 cambios a otros frentes.


## Continuación 16/oct/2026 — requestId auditado y aceptación de invitación vigente

- Se partió del HEAD verificable 5764a413707d6f31bd0fa9d3e722e953ca55749d. Sólo se editaron archivos del Frente 2; no se desplegó ni se aplicó ningún SQL.
- Hallazgo: la RPC hr_request_invitation_intents devolvía hr_invitation_intents.id pero insertaba el evento invitation_requested con data={} (a diferencia del libro in-memory que ya guardaba data.requestId). En docs/hr-employees/20261016_hr_workflows.DRAFT.sql ahora se preasigna v_intent con pg_catalog.gen_random_uuid(), se usa en jsonb_build_object('requestId',v_intent) y se guarda como PK de hr_invitation_intents, manteniendo el evento inmutable. La respuesta request_id devuelve ese mismo UUID. La transacción sigue siendo atómica.
- Ajustados tests/hr-employees-invitation-contract-alignment.test.mjs y tests/hr-employees-sql-draft-integrity.test.mjs. scripts/hr-employees-db-check.mjs contiene aserción preparada para comprobar en PostgreSQL los tres identificadores reales (intención, evento de auditoría, respuesta API), sin confundir event ID y request ID.
- Revisión del contrato de aceptación: los metadatos reales de garciloga-qa incluyen public.organization_invitations.expires_at. El borrador 20261016_hr_verified_identity.DRAFT.sql ahora exige accepted_at < expires_at además de aceptación, cronología con la intención de RR. HH., membresía/correo confirmado y estado no revocado. El fixture de PGlite simula aceptación posterior a expiración y la rechaza. Todo continúa SIN APLICAR.
- docs/hr-employees/IDENTITY_HANDOFF.md define qué hace cada frente, requisitos de idempotencia y lo pendiente: el frente de Identidad debe demostrar la correspondencia explícita entre requestId de RH e identityInvitationId de su propia invitación. La coincidencia de organización/correo/fechas NO demuestra por sí misma ese vínculo; la futura llamada service_role debe originarse en un adaptador confiable de Identidad.
- Se ejecutaron 13/13 aserciones estructurales de los tests de SQL e Identidad sobre contenido EXACTO y ACTUAL de GitHub en arnés JS aislado. No equivale a pruebas Node, ejecución real de SQL, RLS o E2E. Los escenarios PGlite fueron editados, pero siguen pendientes de ejecución.
- GitHub Actions continúa sin runner asignado (0 pasos). No usar ese resultado como prueba de fallos funcionales. No merges, deployments, cambios en Stripe, Identidad, Supabase QA compartido ni producción.

**Pendientes invariables:** ejecutar en PostgreSQL desechable los tres borradores y las pruebas adversariales, ejecutar node --test y TypeScript global, integración real con el dueño del frente 1 y E2E móvil/multiempresa. No declarar "terminado" sin esas evidencias.

## Continuación 16/oct/2026 — vínculo inmutable RR. HH. ↔ Identidad

- HEAD de partida: 96dc7c85174ef610214580558cec2fcddc200122. Cambios limitados al Frente 2; no se tocaron migraciones activas, producción ni Supabase QA compartido.
- Brecha cerrada en borrador: la invitación aceptada de Identidad por correo, empresa y usuario no estaba necesariamente vinculada a la intención HR. La sola coincidencia de atributos no demostraba procedencia.
- Nuevo cuarto borrador: docs/hr-employees/20261016_hr_identity_links.DRAFT.sql. Tabla append-only hr_identity_invitation_links con correspondencia exclusiva uno a uno entre intención HR, organización, empleado e invitación Identity. RLS activado, sin políticas de acceso de clientes; RPC hr_link_identity_invitation únicamente service_role, con comprobación de tenant, correo, intención y estado, enlaces idempotentes y rechazo de remapeos.
- Se rechaza vincular antes de activación una invitación pendiente ya expirada o aceptada antes de la intención; aceptación debe ocurrir antes de expires_at. Identidad debe validar de forma independiente la procedencia al invocar la RPC con credenciales de servidor.
- docs/hr-employees/20261016_hr_verified_identity.DRAFT.sql ahora exige vínculo exacto en hr_identity_invitation_links ANTES de activar empleado, además de comprobaciones anteriores de Auth, membresía, expiración y revocación.
- lib/hr-employees/domain.ts exige UUID identityInvitationId dentro del comprobante y el callback externo continúa siendo fail-closed. Tests de dominio y alineación actualizados.
- scripts/hr-employees-db-check.mjs prepara ejecución de cuatro borradores, con denegación a administradores, rechazo a invitaciones expiradas o previas a intención, detección de enlaces falsificados o reemplazados y rechazo de edición/borrado de enlaces. NO ejecutado contra PGlite/PostgreSQL.
- Verificación puntual: seis cuerpos de test estructural de verified-identity evaluados mediante arnés JS aislado contra los blobs GH reales, 6/6 PASS; seis cruces adicionales de código/fixture/documento, 6/6 PASS. No equivalen a suite Node, prueba SQL real, RLS ni E2E.
- docs/hr-employees/IDENTITY_HANDOFF.md describe llamada al enlace antes de la aceptación. SQL son borradores SIN APLICAR y requieren integración real del dueño del Frente 1.

SIGUIENTE: ejecutar los cuatro borradores contra PostgreSQL efímero, pruebas Node y TypeScript, E2E de aislamiento multiempresa, y coordinación con el servicio confiable de Identidad. No marcar terminado mientras permanezcan los bloqueos de runner y pruebas reales.

## Continuación — ACL del vínculo de Identidad y pertenencia compuesta

- HEAD de inicio verificado: bd35db2e8ae88d89bcdee780e65aec613b2d5641; trabajo exclusivamente en workstream/hr-employees.
- Seguridad: el borrador `20261016_hr_identity_links.DRAFT.sql` ahora revoca explícitamente todos los privilegios directos sobre `public.hr_identity_invitation_links` también a `service_role`, además de `public/anon/authenticated`. La integración confiable puede usar la RPC SECURITY DEFINER, pero no INSERT/UPDATE/DELETE/SELECT directos sobre la tabla privada.
- Integridad relacional: `20261016_hr_records.DRAFT.sql` declara clave única compuesta `(organization_id,employee_id,id)` para `hr_invitation_intents`; `20261016_hr_identity_links.DRAFT.sql` añade FK `(organization_id,employee_id,intent_id)` a esa clave. Esto rechaza a nivel de PostgreSQL vínculos donde el empleado y la intención pertenezcan a expedientes o empresas diferentes, incluso bajo intento de INSERT privilegiado.
- `scripts/hr-employees-db-check.mjs`: añade pruebas negativas de acceso directo con service_role y comprobación de inmutabilidad con rol propietario (para no confundir error de permisos con protección del trigger), además de intento de FK contradictoria con un empleado diferente del mismo tenant. Fixture sigue preparado y no ejecutado contra PostgreSQL/PGlite.
- `tests/hr-employees-verified-identity.test.mjs`: assert sobre `REVOKE` explícito a service_role, clave foránea y escenarios adversariales. Se corrieron los cuerpos reales de los 14 tests estructurales de SQL e Identidad contra archivos exactos de GitHub en arnés JS: 14/14 PASS. Un parseo del fixture de pruebas completó sin error de sintaxis JavaScript, pero no ejecuta consultas.
- `lib/hr-employees/domain.ts`: cinco comprobaciones runtime aisladas ejecutaron su cuerpo exacto del método `markInvitationAccepted`, obteniendo 5/5: comprobante válido, invitación Identity omitida, UUID malformado, requestId incorrecto y verificador no confiable. No equivalen a tests Node completos ni E2E.
- Contrato `IDENTITY_HANDOFF.md` actualizado con ACL, FK triple y requisito de flujo coordinado para corregir invitaciones vencidas; no reasignar intenciones históricas sin un procedimiento definido.
- Restricciones: los cuatro archivos SQL siguen DRAFT sin aplicar; producción, QA compartido, otros frentes, merges y despliegues no tocados.

Pendientes: runner funcional / PostgreSQL efímero para ejecutar las cuatro capas de esquema, permisos reales, RLS, triggers, suite Node, TypeScript y E2E; integración confiable del Frente 1 que verifique el origen del enlace. No certificar como terminado.

## Continuación 16/oct/2026 — frontera de integridad contra invitaciones Identity de otra empresa

- HEAD de inicio: `069af3f6e48cfdf7f7aa38fb0cc6debb64d13464`, rama `workstream/hr-employees`; cuatro SQL continúan como borradores no aplicados.
- Hallazgo: el vínculo privado `hr_identity_invitation_links` tenía FK compuesta para que HR intent y empleado fueran del mismo tenant, pero la FK simple `identity_invitation_id` no impedía insertar manualmente una invitación de Identidad de otra organización o con correo ajeno, si se operara como propietario del esquema. La RPC autorizada ya comprobaba empresa/correo, pero faltaba defensa en la tabla misma.
- Nuevo trigger de INSERT `hr_identity_invitation_links_validate` ejecuta función `hr_validate_identity_invitation_link` (sin privilegios de ejecución pública), coteja empresa, correo, estado de revocación y ventanas de fecha de la invitación Identity con el tenant/empleado/intención. Cuando el triple de intención no existe, deja a la FK compuesta efectuar el rechazo y conservar su señal específica. No se modificaron tablas ni funciones del Frente 1.
- `scripts/hr-employees-db-check.mjs`: se prepararon intentos de inserción elevada con invitación existente en otro tenant y con correo equivocado dentro del tenant. Ambos esperan HR_IDENTITY_INVITATION_MISMATCH. Continúa la prueba de FK compuesta para empleado incorrecto. Son escenarios no ejecutados contra PostgreSQL real.
- `tests/hr-employees-verified-identity.test.mjs`: comprobaciones de contrato contra nuevo trigger y fixture. 14/14 callbacks de verificación estructural de SQL/Identidad ejecutados sobre blobs actuales de GitHub en arnés JS aislado, todos PASS. No equivalen a pruebas PostgreSQL/PGlite, suite Node o E2E.
- `docs/hr-employees/IDENTITY_HANDOFF.md` actualizado para documentar por qué existe la segunda barrera, sin cambios en repositorios/archivos compartidos ni en Supabase QA/producción.

Próximo hito necesario: ejecutar en PostgreSQL desechable los cuatro SQL y las pruebas de roles/trigger/FK; después correr Node/TypeScript/E2E e integrar un adaptador real de Identidad. Si GitHub Actions continúa sin runner, no declarar terminado.

## Continuación — verificación estricta de errores de autorización

- Se reforzó scripts/hr-employees-db-check.mjs para distinguir denegaciones SQLSTATE 42501 de errores arbitrarios. Seis escenarios con rol authenticated/service_role usan ahora deniedPermission: denegación de EXECUTE a HR administrador y denegación directa SELECT/INSERT/UPDATE/DELETE sobre la tabla privada de vínculos de Identidad.
- Esto evita resultados falsamente positivos si una función no existe, falla un esquema o se rompe un argumento. Los errores esperados por triggers/FK continúan verificándose por separado.
- El contenido más reciente del script pasó un análisis de sintaxis JavaScript sin ejecutar el script, y los catorce callbacks estructurales SQL/Identidad volvieron a pasar sobre blobs GitHub: 14/14. No equivale a la ejecución PostgreSQL ni a la suite Node.
- Esta mejora solo afecta pruebas del Frente 2; no se aplicaron migraciones ni se tocó el sistema de Identidad o Supabase compartido.

## Continuación — sintaxis PL/pgSQL y protección contra TRUNCATE

- HEAD de partida: 9d17b8073f00ef6bd8dde0b8efdcab07c5092392. Todos los cambios permanecen en `workstream/hr-employees`, sin aplicación de SQL sobre QA ni producción.
- Se detectó una falla SQL impeditiva: `hr_validate_identity_invitation_link()` en `20261016_hr_identity_links.DRAFT.sql` tenía cuerpo delimitado por `as $`/`end $;`, en lugar de `as $$`/`end $$;`. Se corrigió y verificó el blob de GitHub resultante (`8298ed6758ba4647d386dcd85d0ff514bf3f2824`).
- Precaución importante sobre la verificación de cambios: una sustitución textual inicial interpretó `$$` como expansión del token de reemplazo y produjo commits SIN cambios reales de archivo. Se repitió usando reemplazo mediante función y se compararon los SHA de blobs antes/después. No contar commits vacíos como desarrollo.
- Nuevo test en `tests/hr-employees-sql-draft-integrity.test.mjs`: verifica que la cantidad de funciones y parejas de delimitadores `$$` coincidan en los CUATRO borradores, y rechaza aperturas/cierres simples `$`. Esto es una barrera estructural, no un parser ni ejecución de SQL PostgreSQL.
- Defensa append-only adicional: `TRUNCATE` no dispara triggers por fila de DELETE. El borrador `20261016_hr_workflows.DRAFT.sql` ahora añade triggers BEFORE TRUNCATE por sentencia a las tablas `hr_employee_events`, `hr_license_events` y `hr_invitation_intents`; el borrador `20261016_hr_identity_links.DRAFT.sql` hace lo mismo para los enlaces privados. Reutilizan la función que lanza `HR_HISTORY_IMMUTABLE`.
- Fixture PostgreSQL desechable `scripts/hr-employees-db-check.mjs` ampliado para exigir que el propietario tampoco pueda truncar la tabla privada de enlaces. Sigue sin ejecutarse contra Postgres/PGlite; no hubo escrituras en Supabase compartido.
- Se ejecutaron en un arnés JS aislado los 16 callbacks de pruebas estructurales de SQL/Identidad sobre contenido exacto de GitHub de este ciclo: 16/16 PASS. No es la suite Node ni verifica runtime SQL, RLS, acciones del trigger o E2E.

Siguiente bloqueo real: GitHub Actions sigue sin runner. Cuando haya entorno PostgreSQL efímero y runner disponible, ejecutar de verdad los cuatro SQL, el fixture PGlite, las suites de dominio, typecheck y E2E. Mantener SQL como DRAFT hasta certificación.

## Continuación — XLSX restringido al contenido oficial de sheetData

- Inicio verificado: HEAD `088e9eb993d0cfbbca813e5d694793400e1d1725`, sin cambios a los otros nueve frentes y sin despliegues.
- Hallazgo real: `parseSheet` recorría todos los `<row>` del XML de la hoja, incluso fuera del elemento `<sheetData>`. Un archivo malformado podía agregar filas fantasma en elementos no destinados a datos.
- Corregido `lib/hr-employees/xlsx.ts`: exige exactamente un contenedor `<sheetData>...</sheetData>`, rechaza filas fuera de él y recorre únicamente su contenido para crear la vista previa. Rechaza los casos duplicado, faltante o autocerrado. No amplía soporte a XML arbitrario; es un lector estricto.
- `tests/hr-employees-xlsx.test.mjs`: nuevos casos adversariales para fila ajena al contenedor, segundo `<sheetData>` y sección autocerrada. No son pruebas Node ejecutadas.
- Se ejecutó el bloque real de validación de sheetData obtenido del commit GitHub actual en JS aislado: 6/6 casos PASS (normal, externa, duplicada, autocerrada, faltante, contenedor vacío). Además se ejecutó el cuerpo completo de `parseSheet` con solamente anotaciones de TypeScript retiradas y un lector falso de partes XML, 5/5 PASS; cubrió importación normal, fila externa, contenedor repetido, autocerrado y cabecera sola. No equivale a lectura ZIP completa, `node --test`, TypeScript, Postgres ni E2E.
- Los cuatro archivos HR SQL permanecen borradores. No se han aplicado a Supabase QA/producción ni hubo merge/deploy.

SIGUIENTE: ejecutar `node --test tests/hr-employees-*.test.mjs` y `node scripts/hr-employees-db-check.mjs` en un runner disponible o sandbox con PGlite, luego typecheck y E2E/Identidad. No certificar terminado sin pruebas reales.

## Continuación 17/oct/2026 — XLSX fail-closed con filas/celdas completas y XML válido

- Se partió del commit verificado `0f80bee64fd45eff88bf3256ec626fa3d02215e4` exclusivamente en `workstream/hr-employees`.
- Hallazgo reproducible: aun con `sheetData` delimitado, el parser aceptaba `<row r="2"/>`, `</row>` sobrantes y elementos desconocidos; saltaba fragmentos sin avisar. Se verificó el fallo antes de editar. Ahora exige que todo el contenido de `sheetData` sea una sucesión completa de filas XML y que cada fila contenga exclusivamente celdas completas o espacios. Las filas anidadas, cierres adicionales, fragmentos ignorados y celdas truncadas generan `HR_XLSX_INVALID`.
- `tests/hr-employees-xlsx.test.mjs` incorpora nuevas pruebas para filas autocerradas/anidadas, fragmentos desconocidos y celdas malformadas. Se ejecutó el cuerpo `parseSheet` real extraído de GitHub, con anotaciones TypeScript retiradas y lectura XML simulada: 11/11 escenarios dirigidos PASS. NO es ejecución de `node --test` ni validación de un ZIP real.
- El decodificador `unescapeXml` ahora rechaza caracteres `&` sin escapar, entidades XML desconocidas, entidades incompletas y `<` literal dentro de valores; mantiene entidades escapadas válidas. Se verificaron 9/9 casos sobre el cuerpo exacto de `unescapeXml` obtenido de GitHub. La sintaxis del archivo de pruebas XLSX se compiló en JS aislado sin ejecutar las pruebas.
- `readXml` ahora usa `TextDecoder('utf-8',{fatal:true})`: bytes malformados se rechazan y no se convierten silenciosamente en caracteres de sustitución. El fixture `zip` de pruebas acepta ahora buffers de bytes e incluye una prueba con un archivo ZIP de CRC correcto que contiene UTF-8 inválido. Se ejecutaron 5/5 verificaciones locales Node del decodificador y expresión de entidades. No se ha ejecutado la prueba ZIP completa.
- Los cuatro SQL se mantienen como borradores sin aplicar; no hubo despliegues, merges, cambios en otros frentes ni escrituras de Supabase.

Próximos requisitos de certificación: runner GitHub operativo, `node --test`, PGlite de los cuatro SQL, TypeScript y E2E multiempresa/Identidad. No marcar el Frente 2 como terminado hasta verificar esas pruebas.

## Continuación 17/oct/2026 — una sola interpretación por celda XLSX

- HEAD inicial verificado: `e4e3c6554a4c181b02e571bfc571befe29def036`. Trabajo aislado exclusivamente en `workstream/hr-employees`.
- Vulnerabilidad reproducida antes de aplicar el arreglo: `parseSheet` aceptaba una celda inlineStr con `<extra>HIDDEN</extra>` después de `<is>`, y aceptaba una celda de cadenas compartidas con dos etiquetas `<v>`, eligiendo silenciosamente el primer valor. También `Number('')===0` permitía mapear una referencia compartida vacía al índice cero.
- `lib/hr-employees/xlsx.ts`: la carga de celda solo puede ser una estructura `<is>...</is>` en `inlineStr` o un único `<v>...</v>` para los demás tipos. En inlineStr solo se admiten nodos de texto `<t>` y runs `<r>`; los fragmentos residuales se rechazan. Los índices de cadenas compartidas deben existir, contener solamente dígitos y representar enteros seguros. No se ignoran payloads contradictorios.
- `tests/hr-employees-xlsx.test.mjs`: nuevos adversarios de `<v>` repetido, índice compartido ausente o vacío, contenido desconocido dentro/fuera de `<is>` y resultado positivo de texto enriquecido válido con varios `<r>`.
- Se ejecutó el cuerpo real `parseSheet` de GitHub con anotaciones de tipos TS retiradas y dependencias XML simuladas: 10/10 comprobaciones positivas/negativas PASS. Son pruebas dirigidas sin ZIP real, no equivalen a `node --test`, typecheck ni E2E.
- Verificación transversal de permisos, solo lectura: `lib/company-server.ts` establece `session.manager` cuando el rol es `owner` o `admin`, lo que coincide con `public.hr_can_administer` en `20261016_hr_records.DRAFT.sql`. No se cambió este dominio compartido.
- Supabase QA, producción, Stripe, Identidad y otros nueve frentes siguen intactos. Los cuatro SQL de RR. HH. permanecen DRAFT, sin ejecutar ni desplegar.

PENDIENTE: GitHub runner funcional o Postgres/Node aislados para pruebas PGlite, suites HR completas, TypeScript y E2E con adaptador Identity confiable. No certificar Frente 2 hasta entonces.
