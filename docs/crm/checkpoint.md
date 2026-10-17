# CRM empresarial · Checkpoint exclusivo

Fecha: 2026-10-16. Repositorio: `Garciloga/codezero`. Rama exclusiva: `workstream/crm-enterprise`.
Base verificada: `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.

## Estado conservado en GitHub
- `app/crm/page.tsx`: interfaz autenticada multiempresa con cuentas, contactos, pipeline, tareas, interacciones, planes de éxito, auditoría y reportes.
- `app/api/crm/route.ts`: inserciones y cambios propios del CRM; comprobación de usuario, correo, empresa activa, rol, origen y límite de solicitudes.
- `lib/crm/domain.ts`: validaciones acotadas, reglas de permisos, clasificación de renovaciones/expansiones y puntuación explicable de señales comerciales sin datos fabricados.
- `supabase/migrations/20261016110000_crm_enterprise_core.sql`: cinco tablas CRM, log append-only, políticas RLS de acceso con empresa y perfil activo, FKs compuestas de aislamiento, índices y triggers.
- `supabase/migrations/20261016120000_crm_success_renewals_reports.sql`: planes de éxito, tipos de oportunidad y vistas SECURITY INVOKER para métricas agregadas y señales exactas por cuenta.
- `tests/crm-core.test.mjs`: regresiones puras de datos, estados, importes, riesgo y permisos.

## Resultado de pruebas y límites de evidencia
- Cinco pruebas representativas del núcleo reproducidas en Node 22 con `--experimental-strip-types`: **5 aprobadas / 0 fallidas**, sobre copia local equivalente de las funciones. Comprobación `tsc --noEmit` aislada del dominio: **aprobada**.
- **No verificado:** ejecución del test del checkout final, typecheck integral Next.js, build, E2E, PostgreSQL real, RLS multi-organización, navegador ni accesibilidad.
- SQL **no aplicado** a producción ni a Supabase QA compartido. Vistas y API no están activas sin ambas migraciones.
- La conexión GitHub permitió cambios sobre rama remota, pero no un clone autenticado local: no fue posible materializar un worktree Git físico. Se conserva el aislamiento por rama hasta disponer de checkout.
- Ningún merge, pull request, despliegue, modificación de `main`, de PR #76, ni escritura sobre módulos ajenos.
- **No declarar terminado ni estimar cobertura de 100%.** La puntuación actual es de señales comerciales (interacción, vencimientos, renovaciones), no el Customer Health Score integral con adopción, NPS y uso real.

## Cobertura funcional provisional
| Área | Estado verificable |
| --- | --- |
| Cuentas y contactos | Código backend + frontend, pendiente E2E |
| Leads | Prospectos vía cuentas; entidad y conversión de lead pendientes |
| Oportunidades y etapas | CRUD parcial y seis etapas, pendiente E2E |
| Interacciones | Registro + lectura, pendiente E2E |
| Tareas | Alta, vencimiento y completar/reabrir; alertas automáticas pendientes |
| Cartera | Lista y estado por organización, segmentación avanzada pendiente |
| Customer Success | Planes con objetivo, fecha, avance y estado; journeys pendientes |
| Onboarding y adopción | Estado de onboarding; métricas de adopción e hitos pendientes |
| Health Score | Señales comerciales explicables; score completo pendiente |
| Riesgo de churn | Indicador parcial; gestión de playbooks y alertas pendiente |
| Renovaciones/expansión | Tipificación y fechas; flujo de forecast y seguimiento pendiente |
| Automatizaciones | Pendiente |
| Dashboard | Resumen y agregados reales por moneda y etapa; métricas avanzadas pendientes |
| Historial | Actividades y auditoría insert/update, pendiente validar en DB real |
| Reportes | Vista agregada con RLS invocador; filtros, exportación y análisis avanzado pendientes |

## Próxima continuación estricta CRM
1. Corregir cualquier fallo de SQL/TS/RLS encontrado en checkout local independiente y Postgres **desechable**, sin tocar la QA compartida. Validar permisos usuario de organización A contra B, supervisor solo lectura, filas cruzadas y FKs.
2. Ejecutar `node --experimental-strip-types --test tests/crm-core.test.mjs`, luego typecheck/build del checkout final, pruebas browser y API.
3. Incorporar entidades de leads con conversión, hitos de onboarding, observaciones de adopción, alertas vencidas y playbooks anti-churn **solo en rutas, tablas y APIs CRM**.
4. Agregar paginación, forecast, reportes y exportación, validando volúmenes grandes y monetarios sin mezclar MXN/USD.
5. Actualizar este checkpoint con hechos, SHA, pruebas y fallos restantes. Mantener rama sin merge ni despliegue.

## Límites de integración
Consultar `organizations`, `organization_memberships`, `profiles` y `auth.uid()` exclusivamente para autorización. No añadir columnas ni modificar esas tablas. No escribir a HR, identidad, finanzas, soporte, UI global ni preferencias. Los futuros contratos de integración deberán residir en `lib/crm/`.


## Continuación exclusiva CRM · ciclo 2026-10-16

### Punto de partida verificado
Se recuperó el checkpoint en `ea825f250afa8ce1a6a2d046d869df4dadc6e911` y se confirmó ausencia de cambios ajenos en el diferencial contra `main`. Se conservan la rama y las migraciones originales; no se reinició el trabajo anterior.

### Implementado en la rama (no significa desplegado ni validado E2E)
- `crm_leads`: captación con empresa/contacto/origen/estado, calificación y descarte; conversión atómica e idempotente mediante `crm_convert_lead`, con verificación explícita de organización y rol. El usuario no puede asignar directamente el estado convertido.
- `crm_onboarding_milestones`: cuatro hitos por cuenta (kickoff, configuración, formación y puesta en marcha), progreso calculado de datos reales, restricciones de estado y fecha de cumplimiento controlada por trigger.
- Señales y alertas en la lectura CRM: tareas vencidas, fecha de renovación y periodos de inactividad; no hay todavía un planificador de envío/notificaciones ni playbooks automáticos.
- Auditoría enriquecida con cambios **limitados a campos operativos** (estado, etapa, vencimientos, moneda, importe y progreso). No se registran cambios de correo ni notas privadas en el delta.
- Exportación CSV paginada por organización (500 filas por página y ocho reportes), autenticada, con validación del tipo de reporte, consultas acotadas, controles de permisos, límite de solicitudes y neutralización de fórmulas.
- Frontend `/crm` y rutas backend CRM actualizados con formularios reales para estas operaciones y enlaces de exportación.

### Artefactos CRM añadidos en este ciclo
- `supabase/migrations/20261016130000_crm_leads_onboarding.sql`
- `supabase/migrations/20261016140000_crm_audit_transitions.sql`
- `lib/crm/reports.ts`
- `app/api/crm/report/route.ts`
- `tests/crm-reports.test.mjs`
- `scripts/crm-db-check.mjs` (PostgreSQL PGlite efímero: pruebas de rol, RLS, referencias cruzadas, conversión/reintentos y auditoría)
- Se extendieron `lib/crm/domain.ts`, `app/crm/page.tsx`, `app/api/crm/route.ts` y `tests/crm-core.test.mjs`.

### Estado de pruebas y seguridad
- `tests/crm-core.test.mjs` amplía pruebas de leads, onboarding y alertas; `tests/crm-reports.test.mjs` añade cobertura de CSV.
- `node scripts/crm-db-check.mjs` está preparado para una instancia PostgreSQL desechable con la dependencia ya declarada en el repositorio. **NO se ha ejecutado en esta continuación**: no hay un checkout local autenticado con sus dependencias.
- **NO se han ejecutado ni aprobado aún:** pruebas Node desde el checkout real del commit, `tsc` completo, build Next, API E2E, Postgres/RLS en ejecución, navegador ni pruebas de rendimiento.
- **NO se aplicaron migraciones** a producción, QA compartido ni a ninguna base externa.
- Sin nuevos PR, merges, cambios globales, modificaciones ajenas, trabajo sobre otras ramas ni despliegues.
- Comparación previa a esta actualización del checkpoint: **31 commits por delante, 0 detrás de main y 13 archivos, todos del CRM**; head `a26817043c62569ed34635e1e3a97d634f4f75a7`.

### Próxima continuación sin duplicar tareas
1. Materializar worktree autenticado aislado si el entorno lo permite y ejecutar `node --experimental-strip-types --test tests/crm-core.test.mjs tests/crm-reports.test.mjs`, `node scripts/crm-db-check.mjs`, `npm run typecheck` y `npm run build`. Corregir solo archivos propios del CRM.
2. Validar en PostgreSQL desechable todos los RLS y transacciones, conversiones concurrentes, privilegios, fechas, auditoría y vista `security_invoker`. No interpretar pruebas estáticas como integración aprobada.
3. Desarrollar adopción y satisfacción con origen verificable, Customer Health Score integral, playbooks y automatización idempotente de tareas sin cron global.
4. Implementar paginación y búsqueda nativas en vistas CRM (hoy limitadas a 100), forecast ponderado, segmentación y filtros históricos, sin mezclar monedas.
5. Mantener este documento y evidencias del SHA final al día. La condición `terminado` continúa **sin cumplirse**.

### Límites permanentes
Este workstream solo escribe archivos CRM. Las lecturas de `organizations`, `organization_memberships` y `profiles` son para autorización. Cualquier integración con identidad, HR, facturación y soporte se hará por adaptadores dentro de `lib/crm/`, sin modificar dichos dominios.

## Continuación CRM · ciclo de evidencia, scoring y playbooks (2026-10-16)

### Recuperación y alcance verificado
- Punto de partida: `workstream/crm-enterprise@30aae5a0d287cb10bc113f09361dabc715a9f402`, 32 commits por delante de main.
- Punto de control antes de redactar este bloque: `fc9f0cb74283a14b9c863935f2d08cba3c8ec2e4`, 46 commits por delante, 0 por detrás y 17 archivos CRM exclusivos.
- No se cambió ninguna rama ajena ni `main`; no hay merges, despliegues, PR nuevos ni modificaciones de PR #76 o Supabase QA compartido.

### Código implementado y conservado
- Seguridad de conversión: los INSERT de leads no permiten columnas `status/converted_*` arbitrarias. La conversión privilegiada vive en `crm_private.crm_convert_lead_impl`, y la RPC pública `crm_convert_lead` es SECURITY INVOKER con control explícito de organización/usuario, evitando un SECURITY DEFINER expuesto.
- `crm_adoption_observations` y `crm_customer_feedback`: evidencia manual inmutable con tenant, cuenta, fecha, procedencia, nota auditada, valores acotados y RLS. No equivale a telemetría instrumentada ni encuesta NPS agregada.
- `crm_account_evidence`: última observación por cuenta y tipo; `crm_onboarding_summary`: conteos completos del onboarding fuera del límite de muestras frontend. Vistas SECURITY INVOKER.
- `lib/crm/health.ts`: puntuación compuesta explicable, pesos comercial 35%, adopción 30%, onboarding 20%, satisfacción 15%; observaciones de máximo 90 días, cobertura mínima 50% y requisito de evidencia directa. Devuelve UNKNOWN ante cobertura insuficiente, no inventa adopción ni churn.
- Interfaz `/crm` y API propia para observar adopción, registrar calificación y mostrar las cuatro dimensiones, procedencia/alcance explicitados.
- `crm_private.generate_playbook_tasks_impl` + RPC pública SECURITY INVOKER `crm_generate_playbook_tasks`: generación a demanda de seguimientos para tareas vencidas, renovaciones en riesgo e inactividad, con clave única por cuenta/regla/período y bloqueo transaccional. No envía notificaciones ni crea jobs globales; la rama permanece sin cron ni despliegue.
- La migración `20261016160000_crm_playbook_tasks.sql` restringe INSERT de columnas `automation_key` desde usuarios normales y usa índices únicos para evitar duplicaciones.

### Artefactos nuevos o modificados
- `supabase/migrations/20261016130000_crm_leads_onboarding.sql` (endurecimiento)
- `supabase/migrations/20261016150000_crm_customer_evidence.sql`
- `supabase/migrations/20261016160000_crm_playbook_tasks.sql`
- `lib/crm/health.ts`
- `lib/crm/domain.ts`
- `app/api/crm/route.ts`
- `app/crm/page.tsx`
- `tests/crm-health.test.mjs`
- `scripts/crm-db-check.mjs` (nuevos escenarios de conversiones forjadas, evidencia, RLS y playbooks idempotentes)

### Evidencia realmente ejecutada
- **14 comprobaciones focalizadas PASS**, invocadas en un aislado V8 sobre los cuerpos de funciones recuperados directamente desde GitHub, tras eliminar anotaciones TypeScript solo en memoria. Cubren límites de calificación, fechas, falta de evidencia, ponderaciones, frescura, CSV seguro y alertas.
- Durante el primer intento se detectó y corrigió **un error del propio transformador de prueba**: quitaba la negación de `!==`, dando 0% de cobertura; no era un defecto del código CRM guardado. La ejecución corregida terminó 14/14 PASS.
- No se ha ejecutado el runner Node con el checkout íntegro de la SHA final. No se ha ejecutado `scripts/crm-db-check.mjs` con PGlite, `tsc`, `next build`, navegación E2E ni validación de accesibilidad/volumen. No se debe declarar alguno como aprobado.
- No hay un worktree Git físico autenticado disponible: el intento de acceso desde contenedor carece de red a GitHub. El aislamiento comprobado es **por rama remota**, no por checkout/worktree local.
- No se aplicó SQL a base externa alguna, producción o QA compartida. Persistencia, firmas, RLS y secuencias del flujo entero necesitan prueba real.

### Riesgos y siguientes pasos exclusivos del CRM
1. Ejecutar migraciones consecutivas en PostgreSQL desechable; corregir PGlite/SQL, grants, políticas, conversiones concurrentes, vistas `security_invoker` y funciones privadas.
2. Ejecutar pruebas Node exactas `crm-core`, `crm-reports` y `crm-health`, typecheck y build Next de la SHA final en checkout autenticado aislado; validar ruta y API en navegador.
3. Ampliar métricas con conectores CRM internos de adopción real y evidencia con origen verificado, sin tocar módulos ajenos. El Health Score actual no es predictor validado de churn.
4. Agregar paginación/búsqueda y filtros UI completos (la lista actual usa 100 elementos por bloque), forecast robusto, reportes grandes, pruebas de rendimiento y accesibilidad.
5. Considerar cola/programación propia solo cuando haya entorno CRM aislado, autorización de ejecución periódica y validaciones de reintentos; no configurar cron de otros frentes.
6. Mantener este checkpoint en esta misma rama. La definición de 100% NO está cumplida.


## Continuación CRM · ciclo de forecast y paginación (2026-10-16)

### Estado real recuperado
- Punto de partida verificado: `workstream/crm-enterprise@abd1ac991fffdf3c99d5670b5303e58fe9cbcc1a`, con 47 commits exclusivos frente a `main`.
- Última SHA de código previa a este checkpoint: `d39cc3e2361e8a80e125afecf9c240523febd991`, **54 commits adelante, 0 atrás** y 19 archivos exclusivos CRM.
- No se modificaron PR #76, `main`, otros frentes, Vercel, producción ni Supabase QA compartido.

### Desarrollo guardado en este ciclo
- `lib/crm/forecast.ts`: sumas exactas con `BigInt` en centavos, separación estricta MXN/USD, probabilidades ilustrativas explícitas por etapa, distinción abierta/ganada/perdida y rechazo de entradas monetarias o contadores no seguros.
- `tests/crm-forecast.test.mjs`: validación de etapas, moneda, centavos exactos por encima de `Number.MAX_SAFE_INTEGER`, rechazo de números inseguros y de nombres de etapas/currencies no válidas.
- `app/crm/page.tsx`: visualización del forecast ilustrativo, formato monetario exacto, corrección de etiqueta `done` duplicada, paginación acotada de 100 registros por sección con navegación.
- La presentación explica que la ponderación por etapas **no es forecast comercial aprobado**, ni predicción estadística validada. Reporte de pipeline usa la vista global por etapa/moneda; las métricas de actividad siguen siendo de página.

### Verificaciones realmente ejecutadas
- Se recuperaron los cuerpos actuales de `lib/crm/forecast.ts` mediante el conector GitHub y se ejecutaron **10 aserciones V8**, retirando anotaciones de TypeScript *solo en memoria*: PASS 10/10. Verificadas: importe abierto/ponderado, ganadas/perdidas, separación de monedas, `BigInt`, formato y rechazo de entradas inseguras.
- Esto **no** equivale a ejecutar las pruebas Node del repositorio, typecheck integral, build Next, PostgreSQL PGlite/RLS, UI/E2E ni comprobación de navegadores. Todos esos gates permanecen ABIERTOS.
- Se verificó que solo existen proyectos Supabase de producción (`codezero`) y QA compartido (`garciloga-qa`), sin ramas de desarrollo existentes; **no existe una base CRM aislada autorizada para aplicar SQL**.
- Se comprobó que el contenedor de trabajo no resuelve github.com para un clone autenticado; no se ha creado un worktree Git físico. El aislamiento es mediante rama remota exclusiva y comparación de cambios.

### Pendientes prioritarios para próxima continuación
1. Obtener ambiente local/container con checkout privado autenticado y dependencias del repositorio **sin afectar main**. Ejecutar `npm test` y `node scripts/crm-db-check.mjs` con PostgreSQL desechable, `npm run typecheck`, `npm run build`; corregir solo CRM.
2. Ejecutar pruebas reales de RLS de las seis migraciones, conversión de leads, emisión de playbooks idempotentes, evidencia inmutable y aislamiento organización A/B. Hasta entonces **no aplicar a QA compartido**.
3. Pruebas E2E web, accesibilidad, concurrencia, volumen y CSV; asegurar métricas correctas con paginación/monedas.
4. Ampliar filtrado/búsqueda con límites y contratos de integración propios del CRM; no introducir implementaciones de BI, soporte, identidad o notificaciones.
5. Registrar resultados por SHA en este checkpoint. **No declarar 100% ni responder `terminado`** hasta aprobar todos los flujos y gates.


## Continuación CRM · corrección SQL y guardas estáticas (2026-10-16)

### Verificación del estado de partida y límites
- Rama recuperada en `a8f1e219244bfe7d7d694cb28ce033a89704d386`, 55 commits delante de `main`.
- El contenedor de ejecución tiene Node 22 y TypeScript, pero **no tiene acceso DNS a GitHub** para obtener un checkout privado, ni contiene PGlite ni PostgreSQL. No hay un worktree físico que permita ejecutar `npm test`, `npm run typecheck`, `npm run build` o las migraciones desde un checkout autenticado.
- Permanecen fuera de alcance producción, Supabase QA compartido, PR #76 y otros frentes. No se aplicó ninguna migración.

### Error bloqueante detectado y corregido
- El wrapper SQL `public.crm_convert_lead` en `supabase/migrations/20261016130000_crm_leads_onboarding.sql` tenía un delimitador inválido `as $ ... $;` en lugar de `as $$ ... $$;`. Esto habría detenido la aplicación de la migración.
- Se corrigió el archivo efectivamente en la rama: commit `429abb7604ae0bb9bccda0bb3a31c4f6cba6dfcd`. Se verificó releyendo el contenido actual y comprobando los seis archivos de migraciones.
- La implementación privilegiada sigue en `crm_private`; el wrapper público sigue siendo `SECURITY INVOKER`. No se modificó su comportamiento de negocio ni la autorización.

### Regresión añadida y verificación
- Nuevo `tests/crm-migrations-contract.test.mjs` incluido en el glob preexistente `tests/*.test.mjs`, sin cambios globales de scripts. Revisa delimitadores de SQL, transacciones, nombres de tablas exclusivos CRM, políticas de acceso por organización, wrappers invocadores, vistas `security_invoker` y evidencia append-only.
- Tiene casos negativos que verifican que un wrapper con delimitadores simples o una función sin cierre se detectan.
- **34 aserciones focalizadas** sobre el SQL remoto de las seis migraciones: PASS 34/34, ejecutadas en un runtime V8 de validación estática.
- **6 casos del archivo de test nuevo**: PASS 6/6, ejecutando las funciones del test recuperadas de GitHub con contenido real de las seis migraciones en V8. No constituyen ejecución del runner `node --test` ni del motor PostgreSQL.
- Consultado el commit del archivo de test: no hay statuses CI ni ejecuciones de workflow asociadas.

### Bloqueos vigentes y siguiente trabajo exclusivo del CRM
1. Obtener checkout autenticado independiente con dependencias instaladas, ejecutar el test real de migraciones y las pruebas `crm-core`, `crm-forecast`, `crm-health`, `crm-reports` en Node.
2. Ejecutar el comprobador de RLS y transacciones `node scripts/crm-db-check.mjs` en PostgreSQL/PGlite desechable (NO Supabase QA compartido), corrigiendo únicamente CRM.
3. Ejecutar TypeScript/Next build y E2E con aislamiento por empresa, edición de leads, reportes y playbooks, sin publicar.
4. Seguir corrigiendo fallos verificables y mejorar rendimiento/accesibilidad/paginación propios del CRM. No declarar `terminado` hasta cerrar todas las pruebas y funcionalidades.


## Continuación CRM · compatibilidad, dinero exacto y pruebas (2026-10-16)

### Punto de partida y aislamiento
- Se recuperó el HEAD real `a6bdda709ccb7f362c507676c04fa2ff664e8fc9` (61 commits por delante de `main`).
- Último HEAD de implementación anterior a esta actualización: `acfccd2b9a7988110623f60ab523ee3b95f1ab73`, **69 commits por delante de `main`, 0 por detrás, 22 rutas de archivos CRM**.
- Todos los cambios permanecen bajo `lib/crm/`, `app/crm/`, `app/api/crm/`, `scripts/crm-*`, `tests/crm-*`, `supabase/migrations/*_crm_*` y este checkpoint. Sin cambios al esquema de identidad/organizaciones, otros nueve frentes, despliegues, PR #76, QA compartida ni producción.

### Defectos y acciones verificables
1. **Importación TypeScript/Node:** `lib/crm/health.ts` y `lib/crm/forecast.ts` importaban `./domain`, incompatible con resolución ESM directa bajo Node 22. Se reprodujo `ERR_MODULE_NOT_FOUND` con un caso local, y se comprobó que `./domain.ts` sí carga con `--experimental-strip-types`. El repositorio tiene `allowImportingTsExtensions: true` en tsconfig, y ambos imports quedaron corregidos sin cambiar otros módulos.
2. **Dinero preciso en la API:** la vista `crm_pipeline_summary` ahora entrega `count(*)::text` y `coalesce(sum(amount_cents),0)::text` para impedir la pérdida de precisión en JSON/JavaScript. El forecast ya usa `BigInt`, mantiene monedas separadas y rechaza importes numéricos no seguros.
3. **Pruebas aisladas:** `scripts/crm-test.mjs` lanza exclusivamente las suites CRM con el modo TypeScript requerido por Node 22; la opción `--database` ejecuta además el test efímero PGlite. No modifica el comando global `npm test` ni abre conexiones a Supabase; el runtime fuerza variables a localhost para este comando.
4. **Contratos de esquema ajeno (solo lectura):** `tests/crm-schema-contract.test.mjs` confirma columnas, roles y estado activo de los esquemas de organización, membresía y perfiles ya existentes, y que el CRM no los altera.
5. **Regresión monetaria:** `tests/crm-migrations-contract.test.mjs` verifica el retorno de agregados como cadenas exactas. `scripts/crm-db-check.mjs` añade una verificación PGlite pendiente de ejecución de importes/cuentas del pipeline en SQL y de RLS de otra empresa.

### Evidencia ejecutada en esta continuación
- **21/21 pruebas funcionales focalizadas**: callbacks de las suites `crm-core` (9), `crm-health` (5), `crm-forecast` (4), `crm-reports` (3), usando código fuente real recuperado de GitHub, anotaciones TypeScript retiradas únicamente en memoria y ejecución V8.
- **8/8 pruebas estáticas de migración** y **3/3 contratos del esquema de base**, ejecutadas en V8 con el contenido exacto de GitHub.
- **Prueba real de compatibilidad Node:** una importación local mínima con `./domain` falló bajo `node --experimental-strip-types`; con `./domain.ts` pasó. También se confirmó que Node v22.16 sin la bandera falla al cargar `.ts`.
- **Limitaciones:** las 32 comprobaciones V8 no sustituyen `node scripts/crm-test.mjs` sobre el checkout exacto, ni `tsc`, build Next, navegador o pruebas de integración PostgreSQL. Los nuevos casos PGlite están **escritos pero no ejecutados**.
- No hay worktree privado local ni dependencias del proyecto instaladas en el runtime. No se ha aplicado SQL a ninguna base.

### Siguiente checkpoint
1. Ejecutar `node scripts/crm-test.mjs --database` y `npm run typecheck`/build en un checkout aislado con Node 22 y PGlite instalado; corregir los defectos encontrados solo en archivos CRM.
2. Verificar migraciones SQL en Postgres desechable, roles A/B, invocación directa de RPC, triggers, fechas, auditoría y reportes sin truncamiento.
3. Validar rutas y UX en navegador con datos de prueba CRM, paginación, accesibilidad y casos concurrentes.
4. Continuar cierre de funciones CRM aún parciales; no declarar `terminado` ni 100% sin QA integral.


## Continuación CRM · paginación determinista y confirmación de correo (2026-10-16)

### Punto de partida
- Rama exclusiva recuperada de `807082a9b102204b0698e435250ae2783bd4ff10`, 70 commits por delante de `main`.
- Verificación anterior a esta documentación: **79 commits delante, 0 detrás, 23 archivos exclusivos CRM**.
- No se utilizó ni modificó ningún proyecto Supabase, incluidos producción y QA compartida. Sin despliegues, merges ni cambios en otros frentes o PR #76.

### Problemas detectados y resueltos
1. **Paginación no determinista:** los ocho listados principales y la exportación CSV ordenaban solo por fecha de creación/actividad. Registros con timestamps iguales podían saltarse o repetirse. Ahora cada consulta está ordenada secundariamente por `id DESC`, y el historial de auditoría también.
2. **Última página engañosa:** se infería `hasNextPage` cuando el número de registros mostrados era exactamente 100, incluso si no había una página posterior. Las ocho consultas ahora traen un máximo de 101 filas, presentan solo las primeras 100 y activan la navegación siguiente únicamente cuando la fila de comprobación existe.
3. **Confirmación de identidad vía REST:** la API CRM requería `email_confirmed_at`, pero la función de RLS `crm_private.crm_access` solo verificaba perfil/organización/membresía activos. Se agregó una condición de **solo lectura** sobre `auth.users.email_confirmed_at IS NOT NULL` dentro del helper privado, para que las llamadas directas al Data API no eludan ese requisito.
4. **Comprobación de revocación:** `scripts/crm-db-check.mjs` ahora prueba revocación inmediata por membresía desactivada, perfil inactivo y correo no confirmado. El esquema ficticio de `auth.users` y sus datos de prueba se ajustaron para incluir `email_confirmed_at`; no modifica el esquema real de identidad.

### Nuevos contratos y evidencia
- `tests/crm-pagination-contract.test.mjs` añade cuatro verificaciones de clasificación de ocho consultas por tenant, orden total estable, lookahead de 101, filas visibles de 100, límites y permisos de exportación.
- `tests/crm-migrations-contract.test.mjs` añade prueba estática que obliga a comprobar el correo confirmado en el helper RLS.
- `scripts/crm-test.mjs` incluye el nuevo contrato, sin modificar comandos globales.
- **13/13 contratos PASS**: 9 pruebas estáticas de migraciones y 4 de paginación, ejecutadas en V8 sobre callbacks del archivo de tests y contenido de los archivos exactos recuperados de GitHub. **No son** `node --test`, TypeScript, PostgreSQL o E2E.
- Sin el checkout privado autenticado ni las dependencias `@electric-sql/pglite`, siguen **sin ejecutarse** los casos nuevos y anteriores del comprobador de RLS. No se declara aprobación de PostgreSQL.

### Trabajo pendiente de este frente
1. Ejecutar en worktree autenticado aislado `node scripts/crm-test.mjs --database`, `npm run typecheck`, `npm run build`; corregir defectos reales de las migraciones SQL, políticas, grants y APIs.
2. Probar concurrentemente conversiones y playbooks, expiración de derechos, integridad transaccional, exportaciones, navegación, accesibilidad y carga.
3. Completar búsqueda y filtros avanzados, adopción verificable e integraciones solo CRM conforme a sus contratos y sin interferir con módulos de identidad, RH, billing o soporte.
4. No desplegar o afirmar `terminado`/100% sin evidencias integrales.


## Continuación CRM · integridad de onboarding y señales de salud (2026-10-16)

### Estado real recuperado
- Partida: `workstream/crm-enterprise@73061c70286c69e7fd76af9e9fe4ee1d7229b80f`, 80 commits por delante de `main`, sin commits por detrás.
- HEAD de código verificado antes de añadir esta sección: `5b504ebd72ec4173bd628ceb0ecbdefd15458328`, **85 commits delante / 0 detrás**, 23 archivos modificados todos del CRM.
- No se hicieron cambios fuera de los módulos CRM. No hubo merge, PR, despliegue, escritura en Supabase producción o QA compartida ni cambios en los otros nueve frentes.

### Defectos encontrados y corregidos
1. **Progreso de onboarding truncado:** `app/crm/page.tsx` calculaba el avance por cliente a partir de la muestra paginada de hitos, lo que podía dar porcentajes incorrectos. Ahora usa `crm_onboarding_summary`, agregación completa por empresa y cuenta con `security_invoker`, sin depender de hitos fuera de la página visible.
2. **Salud comercial artificialmente favorable:** `crmCommercialSignals` trataba timestamps de interacción inválidos o futuros como datos suficientes y podía devolver 100/100. Ahora solo admite fecha interpretable dentro del día UTC solicitado; si no existen otras señales observables, responde `unknown`.
3. **Conteos de tareas no fiables:** `NaN`, valores infinitos, negativos o fracciones ahora producen `unknown` en lugar de una puntuación comercial potencialmente engañosa. Un conteo cero válido conserva el comportamiento anterior.
4. **Cobertura de salud compuesta:** al faltar una interacción válida, la dimensión comercial queda en `null` y no infla el porcentaje de evidencia del Customer Health Score.

### Pruebas de regresión y ejecución
- `tests/crm-core.test.mjs`: dos escenarios nuevos sobre fechas inválidas/futuras y contadores no verificables.
- `tests/crm-health.test.mjs`: escenario que garantiza que datos comerciales inválidos no aumenten la cobertura del score integral.
- `tests/crm-pagination-contract.test.mjs`: contrato adicional para impedir que el progreso de onboarding vuelva a depender de la página de hitos.
- **17/17 pruebas focalizadas PASS**: ejecutados los callbacks originales de `tests/crm-core.test.mjs` (11) y `tests/crm-health.test.mjs` (6) con código fuente actual recuperado de GitHub, retirando anotaciones TypeScript únicamente en memoria en V8.
- **5/5 pruebas de contrato de paginación PASS** en validación focalizada previa dentro de este ciclo, con el contenido real de la página y migración de evidencia.
- Los resultados anteriores son pruebas de código focalizadas, **NO** validación de `node --test` en checkout real, typecheck de Next.js, build, PostgreSQL, RLS en ejecución ni E2E.
- El runtime disponible tiene Node 22 y TypeScript, pero no dispone de un checkout Git autenticado ni de la dependencia PGlite del repositorio; se respetó el aislamiento y no se conectó a base compartida.

### Pendiente hacia la terminación
1. Ejecutar el runner propio `node scripts/crm-test.mjs --database` sobre checkout aislado con dependencias, incluyendo todas las migraciones SQL/RLS y concurrencia real.
2. Ejecutar `npm run typecheck`, `npm run build`, navegación UI, accesibilidad y E2E integrales en preview CRM aislada.
3. Ampliar reportes/búsqueda/segmentación y flujos de éxito del cliente con pruebas verificables, evitando datos de adopción inferidos y cambios fuera del CRM.
4. No declarar `terminado` ni 100% sin superar los gates anteriores.


## Continuación CRM · búsqueda de cartera completa y ficha por cuenta (2026-10-16)

### Base y aislamiento
- HEAD recuperado y verificado antes de trabajar: `e4b5e9c8a16b61f2cbea7bd39b3e9fd405d40093` (86 commits por delante de `main`).
- Todos los cambios nuevos están bajo `lib/crm/`, `app/crm/`, `tests/crm-*`, `scripts/crm-*` y este checkpoint.
- No se modificaron `main`, las ramas ni PR #76 de otros frentes, producción, Supabase QA compartida, ni configuraciones globales.
- No se aplicaron migraciones ni se consumieron despliegues.

### Trabajo nuevo guardado
1. `lib/crm/search.ts`: búsqueda textual limitada a 80 caracteres, normalización NFC, rechazo explícito de metacaracteres SQL/PostgREST LIKE (`%`, `_`, `*`, escapes, controles bidi) y paginación acotada hasta la página 9999; construcción de enlaces por `URLSearchParams`.
2. `app/crm/search/page.tsx`: página autenticada de búsqueda por nombre de empresa en cuentas y leads, incluyendo registros fuera de la ventana de 100 elementos del dashboard principal. Verifica correo confirmado, UUID de empresa, empresa activa, membresía activa y rol con acceso CRM; aplica `organization_id` a ambas consultas. Ordena por nombre e ID, con máximo de 50 registros visibles por conjunto y 1 de lookahead.
3. `app/crm/page.tsx`: formulario GET visible que abre la búsqueda CRM para la empresa seleccionada.
4. `app/crm/account/[accountId]/page.tsx`: ficha **solo lectura** de una cuenta encontrada; verifica acceso por empresa y cuenta antes de recuperar contactos, oportunidades, tareas, planes de éxito, interacciones, hitos, señales y evidencias. Cada consulta hija está acotada por `organization_id` y `account_id`, con límite de 50 registros recientes. El resumen de onboarding usa la vista completa y el health score no inventa información.
5. Resultados de búsqueda de cuentas enlazados a su ficha, incluso cuando la cuenta está fuera de los primeros 100 registros recientes. Los leads siguen siendo de consulta en esta página; se gestionan en el panel principal.
6. `tests/crm-search.test.mjs`: validaciones de cadenas, metacaracteres, páginas, links, autorización de consultas y todas las restricciones de acceso a la ficha. La suite se añadió a `scripts/crm-test.mjs`, sin cambiar scripts globales.

### Verificación efectiva y sus límites
- **4/4 pruebas Node 22 reales en entorno aislado** para el núcleo de búsqueda, con copia local equivalente de `lib/crm/search.ts` y una dependencia `crmText` recortada de su implementación CRM real; `node --experimental-strip-types --test` devolvió 4 PASS, 0 FAIL. **No corresponde a ejecutar el checkout completo ni la suite íntegra de GitHub**.
- **2/2 casos de contrato estático de acceso y navegación** ejecutados en V8 leyendo las páginas CRM y el test efectivamente guardados en la rama GitHub: ambos PASS.
- Sin PostgreSQL/PGlite disponible localmente, no se han ejecutado las consultas contra una DB real, el test RLS multitenant, el typecheck completo Next, el build ni E2E. La UI aún no ha sido vista en navegador. No declarar estas validaciones como aprobadas.
- La búsqueda usa coincidencia parcial `ILIKE` deliberadamente limitada y un índice existente por empresa; debe medirse su desempeño con cargas reales antes de despliegue.

### Pendiente del dominio CRM
1. En checkout aislado autenticado con dependencias: `node scripts/crm-test.mjs --database`, `npm run typecheck`, `npm run build`; corregir cualquier defecto detectado exclusivamente en CRM.
2. Probar URL y acceso real de búsqueda/ficha con roles owner, manager, supervisor, learner, empresas A/B y cuentas foráneas en E2E.
3. Completar búsqueda por contacto, filtros de pipeline/cartera y navegación para leads fuera de la muestra si se confirma necesidad; mantener aislamiento entre empresas y límites de rendimiento.
4. No declarar `terminado` ni 100% antes de los gates integrales de seguridad, DB, build y navegador.


## Continuación CRM · ficha de lead, filtros y previsión numéricamente segura (2026-10-16)

### Recuperación y aislamiento
- HEAD inicial recuperado: `d80fe15005dfc27ece2221d9507483c40c24ebc1`, 95 commits por delante de `main`.
- HEAD de implementación anterior a este checkpoint: `94a9674f900382188ee497051fdfe26d535fbabc`, **107 commits delante, 0 detrás, 29 archivos modificados exclusivamente CRM**.
- No se modificaron `main`, producción, QA compartida, otros módulos, PR #76 ni configuraciones globales. Sin despliegues ni migraciones ejecutadas.

### Funcionalidad implementada y preservada
1. **Ficha individual de leads**: nueva `app/crm/lead/[leadId]/page.tsx` con verificación de sesión, correo, UUID, organización activa, membresía activa y rol. Recupera el lead por `organization_id` + `id`, sin devolver datos de una organización diferente. Permite a owner/admin/manager modificar el estado vía la API CRM ya existente y convertir solo leads `new` y `qualified`. Supervisores son de solo lectura; leads `converted` y `disqualified` no pueden iniciar una conversión. Los convertidos enlazan a su cuenta en la misma empresa.
2. **Navegación**: `app/crm/search/page.tsx` y `app/crm/page.tsx` enlazan cada lead a su ficha individual, incluidos los que no aparecen en los 100 registros recientes.
3. **Segmentación de búsqueda**: `lib/crm/search.ts` ahora admite estados allowlisted de cuentas (`all` o los valores de `CRM_LIFECYCLES`) y leads (`all/new/qualified/disqualified/converted`). La página aplica únicamente `.eq()` con valores validados; preserva ambos filtros, texto, página y organización mediante `URLSearchParams`. Se rechazan valores inesperados, páginas negativas y mayores a 9999.
4. **Integridad de pipeline**: `lib/crm/forecast.ts` ahora usa `safeCountAdd` para rechazar desbordamientos acumulados de `openCount`, `wonCount` y `lostCount`. Mantiene monedas separadas y sumas monetarias exactas con BigInt.

### Pruebas y verificación, con limitaciones
- Nuevo `tests/crm-lead-details.test.mjs` (5 casos): autorización, límites de mutación por rol y estado, navegación al lead y cobertura de conversión. Incorporado a `scripts/crm-test.mjs` sin cambios globales. **5/5 PASS** al ejecutar callbacks de prueba obtenidos de GitHub contra los archivos actuales de GitHub dentro de V8.
- `tests/crm-search.test.mjs` ampliado con tres escenarios de filtros, navegación y rechazo de entradas no válidas; **9/9 PASS** sobre código de GitHub adaptado en memoria para V8, con URL shims. Esta validación no es Node/Next real.
- `tests/crm-forecast.test.mjs` ampliado con desbordamiento de conteos, conservando MXN/USD independientes; **5/5 PASS** sobre implementación GitHub adaptada temporalmente en memoria V8.
- `scripts/crm-db-check.mjs` ahora incluye pruebas **redactadas pero no ejecutadas** de rechazo de conversión de lead descartado y bloqueo de regresión de estado tras conversión.
- **Sigue bloqueado**: checkout privado autenticado con dependencias para `node scripts/crm-test.mjs --database`, ejecución PostgreSQL/PGlite real, `npm run typecheck`, `npm run build` y E2E en navegador. Ni el estado ni las pruebas focalizadas justifican declarar 100% o `terminado`.

### Siguiente ciclo CRM
1. Priorizar ejecución integral Node/PostgreSQL en entorno efímero sin tocar ninguna base compartida; verificar que `crm_private.crm_access`, funciones de conversión y RLS efectivamente resisten roles, tenants y concurrencia.
2. Completar filtros/segmentación de cartera y reportes faltantes con datos reales, pruebas de paginación y cargas reproducibles; mantener exclusivamente el dominio CRM.
3. Validar navegación, accesibilidad, renderizado, permisos de supervisión y recuperación de errores de las nuevas fichas de cliente y lead.
4. Mantener `workstream/crm-enterprise` aislada, sin deploy/merge hasta cumplir criterios.


## Continuación CRM · pipeline filtrable por empresa (2026-10-16)

### Base y aislamiento
- Recuperación inicial verificada: `2d8046cb21b8e20cdb539b60f58c6175aaff7948`, 108 commits por delante de `main`.
- Último HEAD funcional antes de este checkpoint: `e2a932d508619f8a838a8271f15b7618e589a356`, **116 commits por delante de `main`, cero por detrás**, 32 rutas modificadas exclusivamente dentro del CRM.
- No se modificaron otros nueve frentes, scripts globales, rama `main`, PR #76 ni ningún proyecto Supabase compartido o de producción. No hubo despliegues, merges ni escrituras en DB.

### Funcionalidad terminada en el repositorio durante este ciclo
1. `lib/crm/pipeline-filters.ts`: contratos tipados con allowlist de etapa comercial (`CRM_STAGES`), tipo de oportunidad (`CRM_OPPORTUNITY_TYPES`), moneda `MXN/USD` y paginación acotada de 0 a 9999. Rechaza expresiones SQL, valores desconocidos, páginas negativas, decimales y otros tipos no válidos. Genera navegación con el UUID validado de la organización, preservando los filtros.
2. `app/crm/pipeline/page.tsx`: pantalla de pipeline de lectura, autenticación, correo confirmado, organización activa, membresía activa y rol CRM de lectura. Filtra oportunidades solo dentro de `organization_id`; segmenta por etapa, tipo y moneda; ordena por `created_at/id`, con 50 resultados y lookahead de 51 para detectar página siguiente; los nombres de cuenta también se recuperan exclusivamente para la organización autorizada.
3. `app/crm/page.tsx`: enlace a la pantalla de pipeline de la empresa actual. No modifica pantallas o contratos del frente BI.
4. `tests/crm-pipeline.test.mjs` registrado en `scripts/crm-test.mjs`: pruebas de los estados válidos y valores inválidos, URLs con contexto, controles de autorización, restricciones de la consulta y paginación.
5. `scripts/crm-db-check.mjs`: dos casos SQL adicionales, **redactados pero sin ejecución PostgreSQL**, de segregación de `won/renewal/MXN` frente a `proposal/new_business/USD`, ocultamiento de datos de otra empresa y rechazo de `EUR`.

### Evidencia y límites de este ciclo
- **6/6 comprobaciones focalizadas** de `tests/crm-pipeline.test.mjs`: tres callbacks de validación lógica de filtros/enlaces (fuente GitHub convertida temporalmente a JS para V8 con URL shims) y tres contratos estáticos sobre el código GitHub de la página, el panel y el test de SQL. Sin fallos.
- El entorno de ejecución disponible tiene Node 22 y `tsc` global, pero no dispone del checkout Git autenticado ni del paquete `@electric-sql/pglite`, Next.js o las dependencias del repositorio. Por tanto **no** se ha ejecutado `node scripts/crm-test.mjs` sobre el checkout, `npm run typecheck`, `npm run build`, migraciones PostgreSQL, pruebas de roles A/B ni E2E. No confundir contratos estáticos con pruebas de integración.
- Pruebas relacionadas al CRM de ciclos anteriores se conservan en la rama, y ninguna ejecución previa sustituye la validación nativa pendiente.

### Siguiente validación necesaria
1. En worktree privado autorizado y aislado: instalar dependencias y ejecutar `node scripts/crm-test.mjs --database`; comprobar que las migraciones y pruebas RLS funcionen en PostgreSQL desechable y resolver fallos únicamente dentro del CRM.
2. Ejecutar `npm run typecheck`, `npm run build` y recorrido E2E de pipeline, búsqueda y fichas con organizaciones y roles A/B; verificar que filtros y páginas mantienen permisos e identidad.
3. Instrumentar mediciones de búsqueda `ILIKE` con volumen CRM real de prueba, antes de afirmar rendimiento empresarial.
4. Mantener intactos producción, QA compartida y demás frentes. No declarar `terminado`/100% hasta contar con esas evidencias.


## Continuación CRM · pruebas de denegación por SQLSTATE y fidelidad del entorno (2026-10-16)

### Recuperación y aislamiento
- HEAD original recuperado: `507a9d4b9964d2b93fa77089b7f8712f93daa1c1`, 117 commits por delante de `main`.
- HEAD previo a este documento: `3b5c473e1001e7592082e4f72a1a011dc48e0a0e`, **126 por delante de `main`, 0 detrás**, 34 rutas modificadas estrictamente CRM.
- Sin despliegues, sin merges, sin PR #76, sin acciones en Supabase QA compartida o producción, sin edición de módulos de identidad/organización ni scripts globales.

### Problemas concretos corregidos
1. **Falsos positivos de integración SQL**: `scripts/crm-db-check.mjs` antes usaba `assert.rejects` genérico para todas las denegaciones. Un error de sintaxis, tabla inexistente o fixture incorrecto podía hacer pasar una prueba de seguridad. Ahora **19 casos negativos** requieren el SQLSTATE exacto de PostgreSQL (`42501` por permisos/RLS, `23514` por CHECK, `23503` por FK, `23505` por UNIQUE, `P0001` por identidad inmutable, `P0002` por lead inexistente en la empresa, `22023` por lead descartado).
2. **Afirmaciones verificables de rechazo**: nuevo `scripts/crm-sqlstate.mjs` con `requireSqlState(label,operation,expectedCode)`; falla si la consulta inesperadamente tiene éxito, si el código es incorrecto o falta, y no ejecuta consultas con expectativas mal formadas.
3. **Pruebas del helper independientes de la base de datos**: nuevo `tests/crm-sqlstate.test.mjs`, incorporado al runner CRM. Valida errores esperados/inesperados, excepciones sin código, consultas que no fallan, expectativas inválidas y cobertura del gate SQL.
4. **Fixture de perfiles distinto al esquema real**: el checker reproducía `status text` y estado inexistente `disabled`. Ahora declara el mismo `public.account_status` enum (`active/suspended/cancelled`) de `supabase/migrations/001_initial.sql`, requiere `profiles.email` y utiliza `suspended` como estado suspendido.
5. **Matriz de permisos**: el gate efímero añade escenarios pendientes de ejecución de escrituras permitidas a manager, comprobación del actor real cuando se intenta falsificar `created_by`, lecturas de supervisor, ocultamiento de learner/otro tenant y revocación inmediata de escritura al cambiar manager→supervisor.
6. `tests/crm-schema-contract.test.mjs` ahora prueba que la configuración efímera reproduzca exactamente el enum real, impida el estado obsoleto y declare casos de revocación.

### Resultados reales y limitaciones
- **5/5 pruebas puras con Node 22** del verificador SQLSTATE en un espejo local; hashes Git SHA-1 comparados con blobs del repositorio: `scripts/crm-sqlstate.mjs` = `b0207f916e287127c17ba3af5f86ea79c89f54c2`, copia local de los cinco tests = versión anterior del archivo de pruebas, a la que después se agregó la exigencia de 19 casos sin alterar esas cinco pruebas.
- La sexta prueba de contrato que lee todo `scripts/crm-db-check.mjs` no pudo ejecutarse en ese espejo local porque ese archivo completo no estaba presente; se validó sobre el contenido real recuperado de GitHub: **19/19 llamadas etiquetadas con SQLSTATE, ninguna llamada de rechazo genérico**.
- **5/5 contratos focalizados V8**: tres contratos originales de esquema de organizaciones y perfiles, uno nuevo de fidelidad de `account_status`, y uno de que el gate requiere SQLSTATE para cada negativa; todos con archivos recuperados de GitHub.
- **Aún no se han ejecutado** las 19 denegaciones ni las migraciones en PGlite/PostgreSQL, porque faltan checkout privado/instalación de dependencias. Este checkpoint **no** debe presentarse como éxito de PostgreSQL/RLS, typecheck completo, build de Next o E2E.

### Próxima puerta de calidad
1. Checkout autenticado aislado con dependencias del proyecto. Ejecutar `node scripts/crm-test.mjs --database` y exigir éxito de todos los casos SQLSTATE, investigar cualquier discrepancia con la base real.
2. Ejecutar typecheck, build y E2E de búsqueda, pipeline, ficha de leads/cuentas con organizaciones y roles A/B.
3. Mantener los datos comerciales separados de identidad, RH, soporte, monetización y los otros frentes. Sin despliegue ni merge antes de QA integral.

## Continuación CRM · corrección de falsas expectativas RLS en pruebas SQL (2026-10-16)

### Estado y aislamiento
- Punto de partida recuperado: `c94d96e7181c294c8f2a0a7b4762edbe0c756bf8` (127 commits por delante de `main`).
- HEAD técnico anterior a este checkpoint: `9d18382bc90b8643b231c3a5058ad403e3b5194f`, 129 commits por delante de `main`, 0 detrás, 34 archivos modificados exclusivamente en el CRM.
- Sin merges, despliegues ni conexiones a bases productivas o QA compartidas; no se editó PR #76 ni módulos ajenos.

### Dos defectos del comprobador de integración corregidos
1. **RLS silenciosa al actualizar:** PostgreSQL, cuando una política `UPDATE USING` no permite la fila, puede ejecutar correctamente el SQL con `UPDATE 0`. Antes se exigía indebidamente SQLSTATE `42501` para el supervisor. Ahora `scripts/crm-db-check.mjs` comprueba que el `UPDATE ... RETURNING` del supervisor devuelve **cero filas** y que, leído por un propietario, el campo `lifecycle` permanece `customer`.
2. **Restricción doble sobre `organization_id`:** para el rol autenticado, un intento de editar una columna no concedida se bloquea por permisos de columna (SQLSTATE `42501`), antes de llegar al trigger. Ahora esa denegación se prueba separadamente del intento con privilegios de mantenimiento, que debe activar el trigger `crm_private.stamp_mutation` y fallar con SQLSTATE `P0001`.
3. **Integridad multiempresa:** caso negativo adicional: un propietario de B no puede insertar una cuenta CRM asociada a la organización A (esperado `42501`). En total el comprobador registra **20 casos de rechazo con SQLSTATE explícito**. El `UPDATE 0` del supervisor se comprueba por separado.

### Verificación efectivamente ejecutada
- **5/5 pruebas Node 22 PASS** de `tests/crm-sqlstate.test.mjs` que no necesitan PGlite: rechazo con código correcto, código diferente, errores SQL/JS inesperados, consulta que debería fallar pero tuvo éxito y expectativa mal formada. Copias locales contrastadas byte por byte con GitHub mediante `git hash-object`: `scripts/crm-sqlstate.mjs` SHA `b0207f916e287127c17ba3af5f86ea79c89f54c2` y `tests/crm-sqlstate.test.mjs` SHA `d77fe83b1a45ec1d7baf51239feeabfd5e8fae98`.
- **7/7 contratos PASS en V8** sobre código obtenido directamente de GitHub: tres contratos de SQLSTATE (número/nombres de casos, UPDATE 0 y doble protección de `organization_id`) y cuatro contratos de esquema compartido/fixture. Son verificaciones de texto/contrato, no PostgreSQL ni Next.js.
- Documentación de PostgreSQL/Supabase contrastada: restricciones por `USING` excluyen filas de `UPDATE` en lugar de producir necesariamente un error; se prueban con resultado `RETURNING` vacío y comprobación posterior de no modificación.
- **Pendientes reales**: ejecutar `node scripts/crm-test.mjs --database` dentro de checkout aislado con `@electric-sql/pglite`; ejecutar `npm run typecheck`, `npm run build` y E2E de rutas CRM en navegador. El contenedor actual no tiene PGlite ni checkout privado completo; no se han ejecutado las 20 negativas sobre PostgreSQL.

### Siguiente ciclo
1. Probar las seis migraciones en PostgreSQL local desechable, corregir cualquier SQLSTATE real distinto y validar RLS A/B, roles, revocación y atomicidad de conversión.
2. Resolver bloqueos de typecheck/build y E2E en un worktree o preview autorizados, sin alterar otros frentes.
3. No declarar el CRM `terminado` o al 100% sin evidencias integrales.

## Continuación CRM · fidelidad del fixture empresarial (2026-10-16)

### Recuperación y alcance
- HEAD inicial recuperado: `33a6bca80bc5abde05f87b9b2c5797281b471fbd` (130 commits por delante de `main`, sin commits por detrás).
- Fuente de esquema compartido inspeccionada **sin modificarla**: `supabase/sandbox/migrations/20261007055422_enterprise_workspace_sandbox.sql`.
- Ningún despliegue, merge, operación sobre producción, QA compartida ni modificación de otro frente.

### Defecto real del comprobador aislado corregido
La tabla falsa `public.organization_memberships` tenía solo `organization_id`, `user_id`, `role` como texto libre y `active`. El esquema empresarial real también exige `display_name` no nulo (longitud 1–120), roles restringidos a owner/admin/manager/supervisor/learner, `reports_to`, clave foránea jerárquica y protección contra `reports_to=user_id`. El fixture ahora reproduce esos campos/restricciones. Cada membresía de prueba incluye `display_name`.

Se agregaron dos pruebas SQL negativas al comprobador PGlite desechable:
- Rechazar un rol ajeno al contrato empresarial (`23514`, CHECK).
- Rechazar una membresía sin `display_name` (`23502`, NOT NULL).

El gate CRM ahora define **22 comprobaciones de rechazo con SQLSTATE esperado**; ninguna debe interpretarse como ejecutada hasta correr PGlite.

### Contratos verificados
- `tests/crm-schema-contract.test.mjs`: nuevo caso que contrasta `display_name`, roles, FK jerárquica y datos de prueba contra el esquema empresarial real.
- `tests/crm-sqlstate.test.mjs`: actualiza el mínimo a 22 denegaciones y exige que se incluyan las dos nuevas verificaciones de fixture.
- **8/8 callbacks de contrato PASS en V8** ejecutados sobre el código y archivos actuales devueltos por GitHub. Cinco de esquema, tres de SQLSTATE y comportamiento de RLS. No son pruebas PostgreSQL.
- El contenedor local sigue sin paquete `@electric-sql/pglite`, binarios PostgreSQL ni checkout completo del repositorio. No se ejecutaron `node scripts/crm-test.mjs --database`, `npm run typecheck`, `npm run build` ni E2E. No atribuir falsamente éxito de integración.

### Puerta siguiente
1. En checkout autorizado y aislado, `npm ci` seguido de `node scripts/crm-test.mjs --database` para detectar fallos reales de migraciones, seguridad de acceso, convertibilidad de leads, role revocation, PostgreSQL SQLSTATE y vistas con `security_invoker`.
2. Validar contra la semántica PostgreSQL de `UPDATE 0` cuando `USING` excluye filas, y el error `42501` cuando se intenta modificar una columna sin permiso.
3. Completar typecheck, build y E2E en entorno propio de preview antes de permitir integración. Mantener la separación entre CRM y los demás frentes.

## Continuación CRM · calidad de datos en salud y alertas comerciales (2026-10-16)

### Estado recuperado y aislamiento
- HEAD original `b0f460487a1118bdb443adb83f6edad79f3162ae` (134 commits delante de `main`, cero detrás).
- HEAD de implementación anterior a este checkpoint: `e73c083cd1963483941a8bbd9d8a3bc8fc5dbf95`, 139 commits delante de `main`, 0 detrás, 34 rutas modificadas exclusivamente CRM.
- No se modificaron `main`, otros frentes, PR #76, producción ni Supabase QA compartida. Sin despliegues ni merges.

### Defectos funcionales corregidos
1. **Falso 100/100 por una renovación futura**: `lib/crm/domain.ts` ya no computa la simple existencia de `renewalOn` lejano (>45 días) como prueba de relación comercial saludable cuando no hay interacciones registradas ni tareas vencidas. `crmCommercialSignals` devuelve `score:null`, `risk:"unknown"` y motivo explícito sin señales suficientes. Mantiene el tratamiento de renovaciones próximas o vencidas como evidencia accionable y respeta la oportunidad de renovación activa.
2. **Fecha inválida en señales comerciales**: la fecha `renewalOn` se valida sin permitir que un valor inválido haga fallar la renderización del CRM; se ignora esa señal, conservando interacciones y tareas verificables.
3. **Alertas robustas**: `crmAccountAlerts` omite fechas de renovación inválidas pero mantiene alertas independientes válidas. Solo considera conteos de tareas vencidas que sean enteros seguros positivos, sin aceptar valores negativos, fraccionarios, `NaN` o infinitos.

### Pruebas y resultados
- `tests/crm-core.test.mjs`: dos pruebas adicionales para la renovación distante/incorrecta sin calificación artificialmente perfecta y la conservación de una puntuación basada en tareas/interacciones cuando la fecha es defectuosa; dos pruebas extra de alertas ante renovaciones inválidas y conteos no confiables.
- `tests/crm-health.test.mjs`: se corrigieron expectativas de cobertura al no considerar una fecha lejana como evidencia de actividad; dos pruebas adicionales de ausencia de aumento de cobertura y fecha inválida.
- **23/23 casos focalizados PASS**: 15 de `crm-core` y 8 de `crm-health`. Se ejecutaron cuerpos originales de prueba y código fuente extraídos de la rama mediante evaluación V8, eliminando sintaxis de tipos únicamente en memoria, sin alterar los archivos comprometidos.
- **Limitación explícita:** no equivalen a la ejecución nativa `node --test`, PostgreSQL/PGlite, `npm run typecheck`, `npm run build`, ni E2E en navegador. Estas puertas aún no están aprobadas.
- Revisadas las prácticas recomendadas de Supabase para RLS, funciones privilegiadas y `search_path`; no se cambió SQL en este ciclo.

### Próxima puerta de integración
1. Ejecutar `node scripts/crm-test.mjs --database` contra instancia PostgreSQL desechable en checkout privado autorizado.
2. Validar typecheck y build de Next.js con dependencias y abrir las pantallas de cuentas, leads, pipeline y reportes con roles y empresas A/B.
3. No declarar `terminado` ni porcentaje 100% sin evidencias de estas verificaciones integrales.

## Continuación CRM · exportación CSV robusta y auditoría paginada (2026-10-16)

### Recuperación y aislamiento
- Punto de partida verificado: `b5a77d968f8a70195b2aaa25a761eae5a38ddabc` (140 commits delante de `main`, ninguno detrás).
- HEAD de funcionalidades y pruebas antes de este checkpoint: `4ae753d24dec6b20c62ac10539cb556492cdcae8` (147 delante, 0 detrás, 37 rutas exclusivamente CRM).
- No se modificaron los otros frentes, scripts globales, `main`, PR #76 ni los entornos de producción/QA compartida. Ningún despliegue o merge.

### Correcciones de exportación comercial
1. `lib/crm/reports.ts` elimina o neutraliza caracteres invisibles de formato Unicode (`U+00AD`, `U+034F`, `U+061C`, `U+180E`, `U+200B–U+200F`, `U+2060–U+206F`, `U+FEFF`) además de controles, bidi y CRLF. Después aplica protección habitual para prefijos de fórmulas (`=,+,-,@` y variantes fullwidth).
2. `tests/crm-reports.test.mjs` agrega dos casos sobre fórmulas ocultas, límites de columna e invariantes CSV, manteniendo Unicode visible y cifras originales.
3. La API `app/api/crm/report/route.ts` conserva lista cerrada de reportes/columnas, 500 registros por archivo, consulta por tenant y descarga con `no-store`; no se modifican API ni permisos.

### Nueva consulta integral de auditoría
1. `lib/crm/audit-filters.ts`: acepta exclusivamente los diez tipos de entidades CRM realmente auditadas, eventos `INSERT/UPDATE` o todos y páginas `0..9999`; valida parámetros y recrea URLs conservando tenant y filtros.
2. `app/crm/audit/page.tsx`: ruta dinámica de lectura, con sesión/correo verificado, pertenencia a organización activa y permiso de lectura CRM. Consulta `crm_audit` solamente con `organization_id`, filtros exactos y orden estable `occurred_at/id`; paginación de 50 eventos + uno de lookahead. Muestra únicamente campos del registro de auditoría permitidos, sin actor_id ni búsqueda de emails/notas. Enlaces de cuentas/leads se mantienen bajo el contexto del tenant.
3. `app/crm/page.tsx`: enlace desde la auditoría reciente (20 eventos) al histórico completo.
4. `tests/crm-audit.test.mjs`: seis pruebas de allowlists, inyección, paginación, auth, tenant, navegación y minimización de datos; incluido en `scripts/crm-test.mjs` exclusivo de este frente.

### Verificación y límites
- **11/11 casos focalizados PASS** usando exactamente el código de GitHub: cinco de CSV y seis de auditoría, con TypeScript retirado solo en memoria y utilidades URL reemplazadas en el comprobador V8 (no en GitHub).
- En los últimos ciclos ya existían casos PGlite, pero **siguen sin ejecución**: falta checkout privado autenticado con dependencias instaladas para ejecutar `node scripts/crm-test.mjs --database`, `npm run typecheck`, `npm run build` y E2E.
- No declarar 100%/terminado, certificación de RLS PostgreSQL, E2E o build a partir de pruebas V8 focalizadas.

### Próxima puerta técnica
1. Ejecutar todas las pruebas CRM sobre checkout con PGlite/PostgreSQL local efímero, incluyendo SQLSTATE, roles, `SECURITY INVOKER`, FK y conversiones idempotentes.
2. Verificar typecheck y build Next y recorridos de auditoría, leads, cuentas, pipeline y exportación con roles y dos organizaciones de pruebas.
3. Medir rendimiento del historial profundo y buscar posible paginación por cursor en conjuntos grandes antes del lanzamiento empresarial. Conservar rama aislada y Zona de abordaje intacta.

## Continuación CRM · acceso anónimo y exportación mínima de auditoría (2026-10-16)

### Recuperación y aislamiento
- HEAD inicial recuperado: `9c053df70b03e579e72b25f772343fa9627ae798` (148 commits por delante de `main`, 0 detrás).
- HEAD de funcionalidad y pruebas previo al checkpoint: `512fa076411bde18dcb225ee5abb887af0d6808b` (153 delante, 0 detrás, 37 rutas modificadas solo en CRM).
- Sin cambios en `main`, PR #76, despliegues, Stripe, identidad, RR. HH., otros frentes, Supabase QA compartida ni producción.

### Cobertura de seguridad SQL agregada
1. `scripts/crm-db-check.mjs`: helper aislado `actingAsAnonymous` abre transacción con `SET LOCAL ROLE anon` y limpia transacción con commit o rollback sin JWT de usuario.
2. Cuatro casos PostgreSQL nuevos con SQLSTATE esperado `42501`: impedir consulta anónima de leads; inserción de cuentas CRM; lectura anónima de auditoría; invocación anónima de `public.crm_convert_lead`. **Total preparado: 26 rechazos con SQLSTATE**.
3. `tests/crm-sqlstate.test.mjs`: mínimo 26 casos, asserts explícitos para los 4 casos anónimos. **4/4 comprobaciones focalizadas de contrato PASS** obtenidas sobre los archivos reales de la rama.
4. Los cuatro casos SQL negativos son **pruebas preparadas, no ejecutadas**; falta instalación de `@electric-sql/pglite` en checkout privado para una certificación de RLS.

### Exportación empresarial de auditoría
1. `app/api/crm/report/route.ts`: añade el reporte `audit` exclusivamente con columnas `id,entity_id,entity_type,event_type,occurred_at`. **Excluye** actor_id, cambios JSON, email, notas, datos personales y datos privados. Reutiliza auth de sesión, correo confirmado, pertenencia a tenant activo, permisos CRM y límite de 500 filas por archivo.
2. Orden especial para `crm_audit` por `occurred_at DESC,id DESC`, necesario porque la tabla carece de `created_at` (los demás reportes mantienen su orden original).
3. `app/crm/page.tsx`: opción “Auditoría (sin actores ni detalles de cambios)” en el menú de exportaciones. La página de auditoría conserva exploración de campos permitidos; el archivo descarga solo datos mínimos.
4. `tests/crm-audit.test.mjs`: contrato explícito de columnas, protección del tenant, límite, cache `no-store` y opción de exportación. **7/7 tests focalizados PASS** en V8 sobre fuentes exactas GitHub, con transformación de tipos en memoria y shims URL. No sustituye Node nativo, Next build o E2E.

### Puertas abiertas
- Ejecutar `node scripts/crm-test.mjs --database` en checkout aislado con dependencias y PGlite para validar las seis migraciones CRM y las 26 negaciones SQLSTATE.
- Ejecutar `npm run typecheck`, `npm run build` y E2E de lectura, búsqueda, conversión, auditoría y exportación en entorno propio.
- Prohibido certificar 100 % / `terminado` hasta superar puertas reales. Mantener secretos y datos personales fuera de reportes y del checkpoint.

## Continuación CRM · auditoría empresarial indexada y comprobación de catálogos (2026-10-16)

### Estado recuperado y aislamiento
- HEAD inicial: `fd43543b5f3a36b87ace2cf0072762f7d5bc3756` (154 commits delante de `main`, ninguno detrás).
- HEAD antes del checkpoint: `8a2b83c613a94fd92b8b500d38a45b431976c200` (158 por delante, ninguno por detrás, 37 archivos exclusivos CRM).
- No se modificaron otros frentes, `main`, PR #76 ni entornos de producción o Supabase QA compartida; no hubo merges ni despliegues.

### Ajustes de integridad y rendimiento
1. `supabase/migrations/20261016110000_crm_enterprise_core.sql` (migración **todavía no desplegada**) actualiza el índice de auditoría por organización a `(organization_id,occurred_at DESC,id DESC)`, acorde con el orden determinista que exige la página `/crm/audit` (50 registros + lookahead).
2. Índice compuesto opcional para filtros exactos y navegación `crm_audit_entity_event_idx(organization_id,entity_type,event_type,occurred_at DESC,id DESC)`; ambos índices comienzan por organización, sin alterar el aislamiento RLS.
3. `tests/crm-audit.test.mjs` ahora comprueba las dos estructuras SQL, el orden por los mismos campos y que `crm_audit` tenga `ROW LEVEL SECURITY` y política de lectura con `crm_private.crm_access`.
4. `scripts/crm-db-check.mjs` añade un caso de ejecución PostgreSQL **pendiente** que, después de cargar migraciones, consulta `pg_indexes` y `pg_class` para verificar los dos índices presentes y `relrowsecurity=true`. Otra prueba de contrato exige esa comprobación de catálogo.

### Verificación
- **9/9 pruebas focalizadas de auditoría PASS** utilizando código auténtico recuperado de GitHub, ejecutado en V8 con eliminación de tipos y simuladores de URL únicamente en memoria. Incluye las siete comprobaciones anteriores más dos pruebas de índices y catálogo.
- **NO se ha comprobado que PostgreSQL use los índices** (el plan real depende del volumen/distribución de datos), ni se han aplicado las seis migraciones del CRM en una base efímera. PGlite `@electric-sql/pglite` no está instalado en el contenedor disponible; un intento de conexión al registro npm falló por DNS. No afirmar aprobación del gate SQL.
- Continúan pendientes la ejecución nativa `node scripts/crm-test.mjs --database`, `npm run typecheck`, `npm run build` y E2E en navegador.

### Siguiente ciclo sin duplicar trabajo
1. Ejecutar las seis migraciones en PostgreSQL/PGlite **desechable y autorizado**; confirmar integridad, RLS, conversiones, 26 rechazos SQLSTATE y consulta de catálogos. Corregir solo errores reales.
2. Medir `EXPLAIN (ANALYZE, BUFFERS)` del histórico en datos representativos para decidir si los índices nuevos aportan ventaja; sin suponer que siempre serán seleccionados.
3. Completar typecheck/build/E2E de autenticación, aislamiento multiempresa, cuentas, pipeline, auditoría y exportaciones antes de integrar en la Zona de abordaje autorizada.

## Continuación CRM · rollback transaccional y autorización RPC revocada (2026-10-17)

### Recuperación verificable y aislamiento
- Punto de partida: `6c7a34d0257a7ae4dd8e12756820d44561add613`, 159 commits ahead de `main`, 0 behind, 37 rutas CRM.
- Se trabaja solo en `workstream/crm-enterprise`, sin cambios en `main`, PR #76, producción, QA compartida, Stripe Live ni otros frentes.
- No se desplegó ni se aplicaron migraciones a entornos remotos.

### Pruebas nuevas de integridad y seguridad
1. **Rollback real de conversión fallida (caso preparado, pendiente PostgreSQL):** `scripts/crm-db-check.mjs` inserta un lead de prueba en la organización A, registra el número inicial de cuentas/contactos, instala temporalmente en la base desechable un trigger de prueba que lanza `P0001` exclusivamente al crear el contacto con un nombre distintivo, invoca `crm_convert_lead` y exige rollback completo. Después elimina el trigger/función temporal y comprueba que el lead continúe `new`, sin `converted_account_id` ni `converted_at`, y que no aparezcan cuentas o contactos nuevos. **Importante:** la falla ocurre en la segunda inserción, cuando la cuenta ya se había insertado dentro de la misma transacción; comprueba ausencia de datos parciales al fallar.
2. **RPC protegido frente a revocación:** se añadieron negaciones `42501` de `public.crm_convert_lead` para un usuario con membresía desactivada y otro con correo sin confirmar, probando el chequeo de `crm_private.crm_access` antes de realizar escrituras. Complementa las pruebas existentes de consulta/inserción y roles.
3. `tests/crm-lead-details.test.mjs` incorpora un contrato de la inyección controlada y verificaciones de rollback para estado del lead y conteos de registros.
4. `tests/crm-sqlstate.test.mjs` exige ahora un mínimo de **29 casos de rechazo con SQLSTATE explícito**, incluido `P0001` de la falla inyectada y `42501` de los dos RPC revocados.

### Resultados reproducibles de este ciclo
- **10/10 comprobaciones focalizadas PASS** en V8 sobre los archivos actuales de GitHub: 6 contratos del flujo de lead y 4 de SQLSTATE/permisos.
- El cuerpo de `scripts/crm-db-check.mjs` pasó análisis de sintaxis JavaScript con envoltura async tras retirar imports exclusivamente en memoria. No demuestra semántica PostgreSQL.
- El contenedor actual tiene Node 22, pero no tiene `@electric-sql/pglite`, binarios de PostgreSQL ni paquete precargado o caché npm pertinente; la red del contenedor no permite instalarlo.
- **No se ejecutaron todavía las 29 denegaciones ni el rollback inyectado en PostgreSQL**. No se ejecutaron `npm run typecheck`, `npm run build` ni E2E. No certificar integración o 100%.

### Siguiente puerta P0
- En checkout aislado con dependencias: ejecutar `node scripts/crm-test.mjs --database` para validar de verdad SQLSTATE, atomicidad, vistas security_invoker, RLS tenant A/B, invalidación de rol y confidencialidad.
- A continuación `npm run typecheck`, `npm run build`, E2E de CRM; solo entonces entregar a la Zona de abordaje bajo autorización.

## Continuación CRM · atomicidad de playbooks y exportación auditada con filtros (2026-10-17)

### Recuperación y límites
- HEAD de arranque verificado: `6e1465986ecb24f0b2212cb01523c5a647f99d96` (**165 commits delante** de `main`, 0 detrás; 37 rutas CRM).
- Cambios exclusivamente en `workstream/crm-enterprise`. Sin merges ni despliegues, sin modificar producción, Supabase QA compartida ni otros frentes.

### Pruebas de integridad incorporadas
1. En `scripts/crm-db-check.mjs`, test de **rollback íntegro de un playbook** que requiere al menos dos tareas: insertar señal de tarea vencida y renovación cercana, provocar error SQLSTATE `P0001` mediante trigger efímero al insertar la segunda tarea y exigir que la primera tarea también haya revertido. En `finally`, se desmontan trigger y función. Comprobar cero tareas con `automation_key`, luego invocar normalmente y exigir 2 tareas creadas y 0 en el reintento idempotente.
2. Denegación `42501` adicional: un propietario de la organización B no puede suministrar el identificador válido de la organización A para convertir un lead de A mediante `crm_convert_lead`.
3. `tests/crm-sqlstate.test.mjs` exige **31 denegaciones SQLSTATE** preparadas; `tests/crm-migrations-contract.test.mjs` incorpora contratos de atomicidad de playbook y autorización cruzada.
4. **15/15 comprobaciones focalizadas PASS** de contratos de migraciones y reglas SQLSTATE en V8 sobre archivos exactos GitHub. El cuerpo JS del gate SQL también pasa análisis de sintaxis. Estas comprobaciones NO ejecutan sentencias SQL en PostgreSQL.

### Funcionalidad de exportación auditada
1. Corregido el desfase entre los filtros de `/crm/audit` y la descarga CSV: `app/api/crm/report/route.ts` valida `entity/event` con `crmAuditFilters` (listas cerradas) exclusivamente para `report=audit`, filtra por `organization_id` en todos los casos y aplica `entity_type` y `event_type` exactamente si se proporcionan. Los demás reportes no cambian.
2. `lib/crm/audit-filters.ts` define `crmAuditExportHref` que conserva empresa, entidad y evento, pero utiliza **página CSV independiente**; por defecto comienza en la página 0 de 500 registros, no traslada incorrectamente el número de página de 50 eventos de la interfaz.
3. `app/crm/audit/page.tsx` ofrece enlace contextual «Descargar CSV: primeros 500 eventos con estos filtros», y aclara diferencia de paginación y exclusión de datos sensibles.
4. `tests/crm-audit.test.mjs` añade casos de filtros y links seguros; **11/11 contratos focalizados PASS** en V8 sobre los archivos reales de GitHub con TypeScript eliminado solo en memoria y simuladores locales de URL. No es un test E2E de descarga real.

### Puertas pendientes
- **31 rechazos SQLSTATE preparados, no ejecutados**. Sin PostgreSQL ni PGlite local instalado; no se conectó a QA compartida ni producción. Las pruebas de rollback de contactos y playbooks son aún afirmaciones por comprobar mediante motor SQL.
- Ejecutar `node scripts/crm-test.mjs --database` en checkout privado autorizado con `@electric-sql/pglite`. Verificar SQL migrations, RLS, privilegios, resultados de rollback.
- Completar `npm run typecheck`, `npm run build` y E2E de exportación filtrada (incluyendo roles owner/supervisor, pertenencia A/B y paginación 50/500).
- No certificar avance 100% ni afirmar estabilidad empresarial sin dichas puertas.
