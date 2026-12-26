# Detroid · Frente 4: Laboratorio corporativo (aislado)

- Rama exclusiva: `feat/detroid-chat-04-corporativo`.
- Base: `detroid` en `fd8be3ca651be71040e143ce688a525cc404cf45` (PR #262, DRAFT).
- No modificar `detroid`, `main`, API, React, matriz de competencias, motor ni SQL remoto.
- Progreso Detroid: **27 % base sin cambio**; ningún incremento hasta integración y QA verificadas.

## Inspección y reutilización

- `lib/organization-server.ts`: `organization_memberships`, `profiles.status`, `organizations.active`, `organization_team_grants` y navegación de organización existente.
- `lib/company-server.ts` y `lib/company-academy-server.ts`: contexto y acceso a academia empresarial; sin extender `can_brand` al laboratorio.
- Migraciones `20261008062034_company_teams_entitlements.sql`, `20261008073155_company_active_scope_guards.sql`, `20261024140000_company_academies.sql`: roles y equipos actuales. `can_view`/`can_invite` NO son permisos editoriales Detroid.
- `lib/detroid/engine.ts`: motor puro `Scenario`/`Command`, `validateScenario`, `decide`/`replay` y `companyName`. Reutilizar sin bifurcar.
- `lib/detroid/attempt-service.ts`: revisiones optimistas e idempotencia por `requestId`; el adaptador `supabase-attempt-repository.ts` **solo soporta intentos personales**, rechaza `organizationId != null`. No conectar laboratorio a ese adaptador.
- `lib/detroid/campaign.ts`: ocho etapas, 24 capítulos editoriales y únicamente el primer capítulo jugable. Servidor Detroid actual bajo flags sandbox; laboratorio sin ruta pública.

## Bloque 1 — Contratos y seguridad [implementación aislada]

- `lib/detroid/enterprise/contracts.ts`: tipos de empresa simulada, editor, versiones, asignaciones, contribuciones, revisión humana, agregación e idempotencia esperada.
- `lib/detroid/enterprise/access.ts`: deny-by-default, permisos separados `read/edit/review/publish/assign`, alcance multiempresa y por equipo, y recarga de perfil/membresía/grants en cada llamada.
- `lib/detroid/enterprise/synthetic-company.ts`: reutiliza `companyName`, normaliza y limita campos, filtra contactos evidentes; no demuestra por sí mismo que todo el contenido sea ficticio. Exigir declaración y revisión humana de seguridad antes de aceptar contenido empresarial.
- `tests/detroid-enterprise-contracts.test.mjs`: fixtures con empresas y usuarios distintos, revocaciones, permisos, equipos y contexto sintético.

## Siguientes bloques y dependencias

2. **Editor**: plantillas aprobadas, actores, restricciones, rúbricas y `validateScenario`; sin inventar competencia ni datos.
3. **Versionado**: flujo draft → validated → in_review → published → archived; snapshot/hash publicado inmutable, eventos auditados, `expectedRevision` y `requestId` transaccionales, edición solo creando una versión nueva.
4. **Equipos**: asignaciones a miembros y equipos activos, decisiones por participante, efectos compartidos y contribuciones trazables, utilizando exclusivamente el motor Detroid existente.
5. **Revisión**: entregables, revisión humana, aprendizajes y propuestas de desarrollo; nunca conceder competencia/certificado automáticamente.
6. **Analítica**: participación/cobertura/tendencias con denominadores reales; suprimir celdas `n < 5` y aplicar supresión complementaria para evitar reidentificación, sin rankings injustificados.

## Seguridad, bloqueos y límites

- La política TypeScript NO reemplaza RLS ni permisos SQL. Toda mutación corporativa requiere actor autenticado por `workspaceUser()`/`getUser()`, tenant/equipo/membresía/grants vivos revalidados **dentro de transacción** con bloqueo o CAS. No confiar en identidades ni permisos recibidos desde JSON del cliente.
- Los grants específicos de laboratorio son **contratos futuros sin persistencia ni RLS**. No reutilizar indebidamente `can_brand` ni permisos genéricos de equipo.
- `RevisionCommand` aún es un contrato: persistencia, auditoría, bloqueo concurrente, publicación inmutable, idempotencia y supresión estadística están PENDIENTES de implementación y QA.
- Ningún SQL DRAFT nuevo necesario en el primer bloque. RLS remoto NO certificado.
- Pruebas locales focalizadas `node --experimental-strip-types --test tests/detroid-enterprise-contracts.test.mjs`: **8/8 PASS** usando copia mínima local del contrato del motor y la función `companyName` del SHA base; NO representa tests dentro del árbol GitHub completo.
- TypeScript focalizado `tsc --noEmit`: **PASS** con contratos mínimos del motor en copia local. Tests globales, CI, BD, RLS real, concurrencia transaccional y despliegue: **NOT RUN / BLOCKED**.
- Producción, Stripe, ramas protegidas, PR #262 y Supabase remoto SIN cambios.


## Bloque 2 — Editor empresarial [implementación aislada]

- `lib/detroid/enterprise/editor.ts`: contratos `ScenarioEditorInput`, `ApprovedScenarioTemplate`, `ApprovedTemplateRegistry`, `PreparedCorporateDraft`, `EditorBindings`; validador puro `validateEditorContent` y preparación `prepareCorporateScenarioDraft`.
- La plantilla procede del catálogo de confianza, no de un flag cliente. Se revalida primero el permiso `edit` y se comprueba el alcance de organización/equipo antes de buscar la plantilla. Catalogo real aún no conectado.
- Las nuevas experiencias conservan los nodos ancla, el nodo inicial y los terminales de una plantilla aprobada; pueden extender el grafo. Se limitan longitudes, cantidades, métricas al inventario de la plantilla, nodos/opciones/efectos y se reutiliza `validateScenario` del motor compartido; efectos diferidos deben apuntar a nodos alcanzables.
- `EditorBindings` conecta actores ficticios con nodos y restricciones con opciones del motor existente. Las rúbricas exigen revisión humana. Se eliminan claves de entrada ajenas al contrato (p. ej., `score`, `autoCertification`).
- `sourceDeclaration: synthetic` es solo una declaración sin verificación. La salida incluye `verified:false`, `humanReviewRequired:true` y el ID del actor autenticado; rechazar emails/teléfonos/URLs evidentes no sustituye auditoría de privacidad.
- `tests/detroid-enterprise-editor.test.mjs`: 12 pruebas nuevas de aislamiento, revocación, permisos de edición delegados, catálogo aprobado, escenarios y decisiones, métricas, restricciones, rúbricas y seguridad editorial.

### Evidencia de pruebas focalizadas

- Entorno local reconstruido de los archivos implicados y del capítulo inicial con los seis nodos base, sin instalar dependencias ni conectar a bases de datos.
- Comando: `node --experimental-strip-types --test tests/detroid-enterprise-contracts.test.mjs tests/detroid-enterprise-editor.test.mjs` → **20/20 PASS** (8 previas y 12 nuevas).
- Comando: `tsc --noEmit -p tsconfig.json` en entorno local con scope de este frente → **PASS**.
- Código y pruebas enviados a GitHub; hashes Git de los blobs del editor y pruebas coincidieron con los archivos locales comprobados.
- No se ejecutaron CI del repositorio completo, RLS remoto, Playwright, pruebas SQL, ni build de Next.js. Ninguna validación de producción está implícita.

### Próximo bloque: Versionado editorial

- Persistencia transaccional aislada, CAS por revisión y reintentos idempotentes; snapshots publicados inmutables, separación autor/revisor, auditoría de transiciones y revocaciones durante la operación.
- El editor únicamente prepara objetos validados; **no guarda ni publica**. No se cambian API, motor, páginas, Supabase remoto, rama `detroid` ni `main`.


## Bloque 3 — Versionado editorial (código aislado, **sin persistencia productiva**)

- `lib/detroid/enterprise/versioning.ts`: servicio de cambios editoriales sobre una colección por `(organizationId, scenarioId)`; `save`, `validate`, `submitForReview`, `review`, `publish`, `archive`, `fork`, `read`.
- Los estados avanzan `draft → validated → in_review → published → archived`. `request_changes` devuelve a `draft`, limpiando la aprobación anterior. `fork` exige versión anterior publicada o archivada, crea una nueva versión con `review=null`, y recalcula el contenido mediante `prepareCorporateScenarioDraft`.
- Se separan permisos `edit`/`review`/`publish`, con relectura de contexto/autorización en cada operación y dentro del callback transaccional; **el adaptador SQL futuro debe repetir la autorización bajo bloqueo y RLS**. Los autores y últimos editores no pueden aprobar la misma versión.
- El revisor humano debe registrar una justificación, decisión y confirmación explícita de revisión de privacidad; ello **no certifica técnicamente** el origen sintético, por lo que queda pendiente el proceso editorial operativo de privacidad y la integración.
- Las versiones `published` y `archived` no admiten modificaciones de contenido. SHA-256 sobre serialización canónica protege snapshots; el archivo solo modifica metadatos. No existe certificado ni reconocimiento automático de competencias.
- El contrato `EditorialJournalRepository.transaction` exige transacción **serializable con bloqueo** y commit atómico de versiones, auditoría, revisiones, `requestId` y respuesta idempotente; el SDK Supabase con `SELECT` + `UPDATE` independientes **no satisface** el contrato. NO se implementó adaptador remoto ni migración.
- `tests/detroid-enterprise-versioning.test.mjs`: 12 pruebas nuevas usando adaptador en memoria con exclusión por organización/escenario (no RLS). Cubren publicación y archivo, hash, bifurcación, dos escrituras simultáneas, idempotencia, revocación, aislamiento, separación de tareas, cambios solicitados, integridad de auditoría y detección de adulteración.
- Evidencia focalizada local (entorno reconstruido): `node --experimental-strip-types --test tests/detroid-enterprise-*.test.mjs` → **32/32 PASS** (8 seguridad + 12 editor + 12 versionado). `tsc --noEmit -p tsconfig.json` → **PASS** del alcance TypeScript local; se usaron `@types/node` globales en el entorno de prueba, no se instalaron dependencias de producto.
- Los SHA de blob calculados localmente con `git hash-object` coincidieron con los SHA de GitHub para `versioning.ts` y su prueba, por lo que el código probado es el publicado en esta rama.
- No hay ejecutor CI/repo completo, migraciones remotas, RLS, servicio HTTP, integración entre frentes, ni despliegue; **no afirmar producción ni BD certificada**.
- Bloque 4 siguiente: contratos de campañas multiusuario, asignaciones y decisiones compartidas, sin crear un segundo motor; la persistencia corporativa exige un adaptador transaccional y autorización de equipos vigente.

**Avance global Detroid: 27% base, sin incremento por no existir reconciliación/integración ni certificación de infraestructura.**


## Bloque 4 — Simulaciones por equipos (base aislada)

- `lib/detroid/enterprise/team-simulation.ts`: servicio `corporateTeamService` con acciones `create`, `activate`, `submit`, `close`, `view` y `contributions`. Orquestación pura sobre **el mismo motor** `decide`/`replay`/`learnerView`; no hay segundo motor ni puntuación nueva de competencias.
- `TeamScope` enlaza `organizationId`, `teamId` y `assignmentId`; se comprueba perfil, organización, membresía activa, equipo y pertenencia al equipo mediante `TeamRosterSource` proporcionado por un servidor confiable. El actor llega desde una sesión autenticada, nunca del JSON de petición.
- `PublishedCorporateScenarioSource` exige versión editorial publicada, hash SHA-256 intacto, revisión humana de privacidad y coincidencia de tenant/equipo/escenario. Versiones archivadas conservan continuidad de asignaciones previas; **no admiten asignaciones nuevas**.
- El editor define actores ficticios y `bindings.nodeActors`. `TeamSeat` asigna cada usuario real del equipo a exactamente un actor ficticio. En cada decisión solo se admite el rol habilitado para el nodo actual. Mínimo dos y máximo veinte participantes por simulación (límite de este candidato, no capacidad comercial final).
- El estado se registra como `pending → active → closed`, con comandos individuales ordenados y atribuidos a participantes, revisionado optimista `expectedRevision`, auditoría y `requestId` idempotente. Reintentos idénticos solo devuelven la respuesta anterior si el permiso sigue vigente; misma clave con carga diferente devuelve conflicto.
- `view` usa `learnerView` para no exponer nodos futuros, efectos pendientes ni respuestas privadas; oculta opciones de decisión a participantes sin turno. `contributions` requiere permiso independiente `read` y muestra identidad/rol ficticio, decisión, diferencias de métricas simuladas y activaciones diferidas, **sin exponer justificaciones escritas**.
- Los comandos recibidos se convierten al tipo canónico `Command`; propiedades adicionales del cliente no se guardan. Hash de versión editorial se verifica en cada acción; cambios inesperados impiden continuar.
- **Límite técnico explícito**: el servicio presupone que `TeamJournalRepository.transaction` implementa aislamiento SERIALIZABLE con bloqueo por clave, CAS y escritura atómica de decisiones/auditoría/idempotencia, y que los adaptadores SQL repiten autorizaciones dentro de la propia transacción y aplican RLS. Ninguno de esos adaptadores se ha creado ni desplegado. Lecturas remotas, rotación de roles durante una transacción y RLS en Supabase permanecen **NO CERTIFICADOS**.
- No es una implementación de votaciones simultáneas o ramas paralelas; las decisiones se integran secuencialmente y se concilian por revisión, para evitar un motor causal alternativo.

### Pruebas del bloque 4

- `tests/detroid-enterprise-team-simulation.test.mjs`: **16/16 PASS** locales (asignaciones, roles, diferencias métricas compartidas, 2 escrituras concurrentes, idempotencia, revocaciones, aislamiento de dos organizaciones y equipos, archivado, cierre, filtrado de campos no confiables y adulteración del snapshot).
- Acumulado de tests focalizados del Frente 4: **48/48 PASS** mediante `node --experimental-strip-types --test tests/detroid-enterprise-*.test.mjs`.
- TypeScript focalizado: `tsc --noEmit -p tsconfig.json` **PASS** en el entorno reconstruido del Frente 4. No se corrió el build general Next.js ni la CI del repositorio.
- SHA Git blob del módulo: `9d79933ddd3b2023dc2ef3a5bbeadc521736de67`. SHA Git blob de prueba: `5c9a25c47f16657d3ec5f9e77fa9a535c0678d9a`. Ambos se verificaron idénticos entre entorno de prueba local y GitHub.
- Ninguna migración SQL creada o aplicada; no se tocaron `detroid`, `main`, PR #262, producción, Stripe ni Supabase remoto.

### Siguiente bloque: Evaluación corporativa

Contrato de entregables por asignación, revisión humana, conclusiones interpretadas y propuestas de aprendizaje vinculables de manera explícita al catálogo existente. No emitir certificaciones ni inventar niveles.

**Progreso global Detroid: 27% de referencia; sin incremento hasta reconciliación técnica, integración y QA verificable.**


## Bloque 5 — Evaluación corporativa [implementación aislada]

- Archivo nuevo `lib/detroid/enterprise/evaluation.ts`: `corporateEvaluationService` (`submit`, `review`, `view`). No modifica el motor, la API, componentes React, la matriz de competencias, los capítulos ni el catálogo central.
- Vinculación a `TeamAggregate` **cerrado**, verificación de tenant/equipo/escenario y hash de la versión editorial `published` o `archived` aprobada. Se reutiliza la trazabilidad de decisiones del mismo motor; cada participante solo puede vincular su propio índice de decisión como evidencia.
- Entregables acotados: `analysis`, `reflection`, `action_plan` con identificador, texto ficticio y secuencias de decisión propias. Revisión humana sobre **todas** las rúbricas editoriales existentes (`supported`, `partial`, `not_supported`), sin fabricar capacidades, niveles, certificaciones ni clasificaciones individuales.
- `reviewed` finaliza la revisión y no admite edición silenciosa. `needs_changes` habilita nuevo envío, invalida revisión previa y conserva revisiones/auditoría del proceso. Solo el participante activo del equipo puede entregar; únicamente un revisor con permiso separado `review`, distinto del participante, puede evaluar.
- Acciones de desarrollo guardan solo `activityKey` y una justificación. `CorporateTrainingCatalog.findActivity` debe conectarse a **las actividades reales vigentes** de `lib/role-training-content.ts` (`findTrainingActivity`), no a un catálogo paralelo ni a competencias inventadas. El contrato aislado no crea asignaciones formativas automáticamente.
- Control `requestId` idempotente y `expectedRevision` con bitácora mínima, sin copiar motivos privados a auditoría. Los reintentos vuelven a exigir membresía/permiso activo y el journal rechaza tenant mal etiquetado.
- `EvaluationRepository.transaction` es una **interfaz pendiente de implementación SQL real**. Exige una operación SERIALIZABLE o equivalente con aislamiento, bloqueo, revalidación transaccional de identidad/membresías y auditoría + escritura idempotente atómicas. El adaptador `TeamJournalRepository` del bloque 4 también permanece pendiente.
- Los filtros de contactos/URLs/control visual son barreras acotadas; **no verifican que todos los textos sean sintéticos**. Revisión editorial de privacidad, política de retención, RLS de lectura por interesado/revisor y RLS multiempresa requieren validación de infraestructura.
- `tests/detroid-enterprise-evaluation.test.mjs`: **16/16 PASS locales** para entregables propios, revisión y devolución humana, aislamiento, revocación, integridad de snapshots, idempotencia, concurrencia, catálogo vigente, limpieza y ausencia de credenciales/competencias automáticas.
- Total focalizado en entorno local `/mnt/data/front4`: `node --experimental-strip-types --test tests/detroid-enterprise-*.test.mjs` → **64/64 PASS**; `tsc --noEmit -p tsconfig.json` → **PASS**.
- Blobs contrastados: `evaluation.ts` SHA `4cdaa86456f83472df208b4ff4116c2ac9796c02`, `detroid-enterprise-evaluation.test.mjs` SHA `c8760a778879cd38ac4d4dc2e3ab77a817f43e39`. GitHub coincide exactamente con archivos probados.
- Estas pruebas utilizan un repositorio de memoria y datos sintéticos; **no** se ejecutaron CI completo, pruebas RLS remotas ni QA de producción. Sin migraciones SQL aplicadas, merges, flags públicos, despliegues o cambios en PR #262.

### Próximo bloque 6 — Analítica empresarial

Preparar proyecciones agregadas de cobertura, participación, decisiones y tendencias con denominadores observados, privacidad de celdas pequeñas (`n < 5`) y supresión complementaria sin producir rankings individuales. Conservar 27% global de Detroid hasta integración/QA verificadas.


## Bloque 6 — Analítica empresarial [implementación aislada]

- `lib/detroid/enterprise/analytics.ts`: contrato `SealedCorporateAnalyticsSource` y proyector puro `corporateAnalyticsProjection` para cohortes **mensuales de creación de asignaciones**, exclusivamente de una organización. Reutiliza `TeamAggregate`, `EvaluationJournal`, membresías activas y asignaciones de formación existentes; no introduce motor, matriz de competencias, identidad o panel paralelo.
- Indicadores: `decisionParticipation` (participantes con decisiones / asignados), `scenarioCompletion` (participantes en escenarios cerrados / asignados), `humanReview` (participantes con revisión humana concluida / asignados), `trainingCoverage` (miembros activos con actividad formativa asignada / miembros activos), `trainingCompletion` (personas con al menos una actividad completa / personas asignadas a formación). **Son tasas descriptivas, no mediciones de capacidad individual ni acreditaciones**.
- El adaptador futuro debe garantizar registros de fuente autoritativos, consistentes, completamente paginados y sellados después del cierre de cada cohorte, sin actualizaciones posteriores. Los estados posteriores de cohortes viejas y los fallos de paginación se han de tratar antes de certificar. `sealedAt` es un contrato del proveedor: sin persistencia SQL, el proyector no puede demostrar por sí mismo que los datos sean inmutables.
- Privacidad por defecto: solamente periodo de calendario `YYYY-MM`, sin filtros arbitrarios por persona, equipo, puesto o escenario; ninguna ID personal, puntuación individual, comando, motivo ni recuento exacto sale del informe. Para revelar una tasa el denominador debe ser ≥10 y tanto el numerador como su complemento deben ser ≥5. Redondeo a múltiplos de 10 puntos porcentuales y supresión si redondearía a 0% o 100%.
- Las tendencias solo devuelven `up/flat/down/suppressed` entre dos cohortes consecutivas; si cualquiera de las tasas relevantes está suprimida, también se suprime su tendencia. No hay exportación granular ni ranking de empleados. `hypotheticalParticipation` es una suma de puntos porcentuales sobre un agregado ya publicable, marcada como `hypothetical`, **no una predicción** y no desbloquea tasas suprimidas.
- Doble verificación de permisos `read` con `requireLaboratoryPermission`: antes de acceder a datos y antes de devolver resultados; los adaptadores requieren RLS y comprobación de tenant/rol real en base de datos. No se reutilizan los permisos de `can_brand`, `can_view` o `can_invite` como autorización corporativa.
- La lógica rechaza incoherencias de tenant, IDs duplicados, integrantes externos, decisiones de personas no asignadas, formaciones desconocidas y cortes mensuales no sellados. Para despliegue es necesario endurecer privacidad contra ataques de diferenciación mediante sucesivas exportaciones o variantes temporales, garantizar snapshots irrevocablemente sellados y revisar retención y consentimiento.
- `tests/detroid-enterprise-analytics.test.mjs`: **13/13 PASS local** en Node 22 (`--experimental-strip-types`), incluyendo umbrales y complemento, 0/100, cohorte incompleta, filas cruzadas, identidad revocada, consultas denegadas, tendencia protegida y valores hipotéticos. TypeScript focalizado `tsc --noEmit --strict --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` **PASS** con contratos aislados de los tipos dependientes. **No** equivale a `npm run typecheck` de todo el repositorio.
- Evidencia de integridad exacta del código probado: blob `analytics.ts` `b5c5ea0dc4fce39333fccedeaae5a03ecb84ee48`, blob de prueba `2b4ee62737df96c9ff3e07bbf2382ed5dbff5f03`; hashes idénticos en GitHub.
- Los 64 tests de bloques anteriores se reportaron en los cortes correspondientes, pero **no se repitieron** en este ciclo: total acumulado documental 77 casos focalizados, no 77 tests reejecutados aquí.
- **No ejecutado/certificado**: adaptador de cohortes sobre PostgreSQL, RLS remoto, cómputo real de cohortes y datos productivos, queries con permisos cambiantes, protección completa frente a reconstrucción por consultas solapadas, CI, Next.js build, E2E de navegador, integración global Detroid y publicación.
- No hay SQL nuevo, PR #262 sigue DRAFT, no se cambia `detroid`, `main`, producción, Stripe ni Supabase remoto.

## Cierre del alcance aislado 1–6 y entrega a Frente 6 (integración)

Contratos, editor, versionado, equipos, evaluación y analítica tienen candidatos de código y pruebas focalizadas. **Ninguno de los seis bloques equivale a una funcionalidad empresarial activada o certificada.** Para integrar: (1) reconciliar el SHA base del PR principal y los otros cinco frentes, (2) adaptar persistencia SQL transaccional y versionada, (3) reconciliar RLS real de membresías/equipos/grants y snapshots, (4) conectar academia sin duplicación, (5) correr test completos, pruebas adversarias multiempresa y QA UI, (6) solo tras autorización independiente decidir despliegue.

**Detroid global: 27% de referencia**, sin aumento hasta integración y certificación verificadas.


## Fase de preintegración — conciliación de linaje entre tres módulos (sin despliegue)

- `lib/detroid/enterprise/lineage-preflight.ts`: agrega `inspectCorporateLineage(input: unknown)` como verificador **puro, de solo lectura y fail-closed** de referencias entre una versión editorial, una asignación empresarial y su evaluación opcional. Es un contrato auxiliar para Frente 6; no sustituye a los validadores transaccionales de los seis bloques.
- Comprueba que `organizationId`, `teamId`, `scenarioId`, `version` y hashes editoriales referenciados coincidan, que el escenario conste publicado o archivado con revisión humana de privacidad, que actores ficticios y plazas sean consistentes y que ninguna decisión venga de un usuario ajeno a la asignación.
- Para la evaluación vinculada exige asignación **cerrada**, participantes únicos y existentes, secuencias de decisiones propias y cobertura exacta de las rúbricas aprobadas para una evaluación marcada como `reviewed`, con revisor distinto del participante.
- La respuesta contiene únicamente `status: compatible | blocked` y códigos genéricos de error; nunca devuelve datos de personas, decisiones o nombres de empresas. **Compatible significa únicamente consistencia estructural**, no revisión efectiva de identidad, autenticidad de hash, autorización, ausencia de datos personales, RLS ni certificación de seguridad.
- La comprobación de hash solo compara los valores guardados. **No recalcula el hash** del contenido; los adaptadores/editoriales deben usar `editorialHash` sobre la copia íntegra y verificada antes de confiar en ellos. La reejecución de decisiones debe usar `replay` del motor Detroid, no un motor paralelo.
- `tests/detroid-enterprise-lineage-preflight.test.mjs`: 18 pruebas locales con casos de alteración de organización/equipo, versión, hash, revisión de privacidad, identidades ajenas, reintentos duplicados, anotaciones de decisiones y rúbricas inconsistentes.
- Ejecución local **actual**: `node --experimental-strip-types --test tests/detroid-enterprise-lineage-preflight.test.mjs` → **18/18 PASS**, `tsc --noEmit -p tsconfig.json` en mini-proyecto aislado de `lineage-preflight.ts` → **PASS**.
- SHA de blobs verificados con `git hash-object` y GitHub: `lineage-preflight.ts` `db8742681c98eada5522d7048da952acd29d98fb`, prueba `2412a4a622cb381af9217c5a565da26f1a854926`. Coinciden bit a bit.
- Las 77 pruebas anteriores se conservan como evidencia histórica de bloques anteriores; **no se reejecutaron** en esta fase. Total documental 95 casos focalizados definidos, no 95 reejecutados en el mismo ciclo.
- El archivo no se invoca desde rutas API ni UI; **ninguna función nueva se activó para clientes**. No hay migraciones SQL nuevas, modificaciones a `detroid`/`main`, publicación, Stripe, Supabase remoto ni producción.
- Siguiente responsable: Frente 6 de integración. Debe ejecutar pruebas E2E y multiempresa sobre los adaptadores SQL reales, revisar llamadas con service-role, permisos RLS, atomicidad SERIALIZABLE o equivalente, relectura de membresía dentro de transacciones, amenazas por consulta analítica diferencial y congelación de snapshots.
- **Avance global Detroid 27%**, sin incremento hasta integración y certificación verificables.


## Endurecimiento previo a integración — hash, replay y auditoría

**Motivo comprobable:** El verificador `lineage-preflight.ts` comparaba únicamente el hash almacenado en la versión editorial contra el hash almacenado en la asignación. La comparación no detecta dos hashes iguales pero falsificados, ni una cadena de decisiones no ejecutable por el motor, ni una bitácora adulterada. Se ha conservado como verificador estructural de primer nivel, sin romper los contratos anteriores.

**Nuevo código:** `lib/detroid/enterprise/integrity-gate.ts` exporta `verifyCorporateIntegrity(snapshot)`; consume `inspectCorporateLineage`, **recalcula** `editorialHash(content)` y usa `validateScenario` y `replay` del motor Detroid existente, no un motor paralelo. Revalida el actor ficticio autorizado para cada nodo decidido, el estado terminal antes de cerrar y la concordancia ordenada de decisiones con los eventos de auditoría.

**Integridad de bitácoras:** valida revisión y cantidad de eventos, secuencias, vinculación autor/decisión y clave idempotente, una sola creación, activación única, cierre único y final, rechaza acciones desconocidas, activación después de cierre y eventos duplicados. Para evaluación valida revisión, secuencias, identidades mínimas, acciones `submit/review`, request IDs únicos y compatibilidad básica de estados. Las respuestas únicamente tienen estado y códigos de falla genéricos; no exponen datos personales.

**Pruebas nuevas:** `tests/detroid-enterprise-integrity-gate.test.mjs`, **21/21 PASS** en un entorno Node 22 local de pruebas focalizadas, con espejos mínimos del motor, hash y preflight. Se verificó `tsc --noEmit -p tsconfig.json` del subproyecto de pruebas focalizadas: **PASS**. Los SHA Git de los archivos íntegros probados coinciden con los publicados en la rama: `integrity-gate.ts` **505e2e75bdadfe15dbcc25e172f6eebee9022920**, prueba **73474cc25c4046b73d9762e56b607f6de7bed87c**.

La cifra documental acumulada pasa de 95 a **116 casos focalizados definidos**, pero **en este ciclo se ejecutaron solo los 21 nuevos**, no toda la suite del repositorio. Esta evidencia no demuestra compatibilidad con cada dependencia real de `main` o `detroid`: la CI integral sigue pendiente.

### Contrato de QA / SQL requerido para Frente 6

1. **Snapshot consistente:** obtener versión editorial, asignación, auditoría y evaluación bajo una misma foto transaccional, evitando cambios entre lecturas y actualización silenciosa de versiones. La función nueva solo procesa los datos recibidos: no los carga ni los bloquea.
2. **Autorización persistente:** derivar actor de `auth.uid()` / sesión validada; revalidar `profiles.status`, `organizations.active`, `organization_memberships.active` y `organization_team_members` dentro de la mutación protegida, más grants Detroid específicos. Ningún `can_brand`, `can_view` o `can_invite` concede permisos al laboratorio.
3. **RLS sin excepciones:** verificar tanto `USING` como `WITH CHECK` en UPDATE; probar que perfiles de otra empresa/equipo y usuarios suspendidos no pueden seleccionar, actualizar, asignar, publicar ni leer entregables. No exponer payloads de journals sin filtros para participantes.
4. **Control de simultaneidad:** CAS por `expectedRevision` y `requestId` en una única transacción SQL por organización/recurso; pruebas de dos conexiones concurrentes (solo una escritura debe aceptar la revisión original) y de reintentos idénticos/diferentes.
5. **Estados inmutables:** publicar únicamente con aprobación humana independiente; bloquear escrituras sobre contenido publicado/archivado; comprobar que rollback revierte conjuntamente cambios, auditoría e idempotencia.
6. **Límites de privacidad:** revisar consentimiento, origen sintético, acceso a razones/evidencias, vencimiento/retención, analítica de cohortes y consultas diferenciadas. Nunca convertir evidencia simulada en certificados ni niveles automáticamente.

**Estado:** los puntos SQL/RLS anteriores permanecen **BLOCKED / NOT RUN**; ni `integrity-gate` ni el test local son certificación PostgreSQL. No se cambió `detroid`, `main`, PR #262, Stripe, Supabase remoto o producción. El siguiente cambio con efecto sobre datos requiere implementación controlada y QA del Frente 6.

**Avance Detroid global: 27% de referencia, sin incremento.**


## Endurecimiento adicional — auditoría de evaluaciones por participante

La inspección adversaria detectó que el chequeo anterior solo verificaba integridad general de la bitácora (revisión total, secuencias y claves únicas), pero podía aceptar una revisión atribuida a otro revisor, dos entregas seguidas o una revisión anterior a la primera entrega.

- Se endureció `lib/detroid/enterprise/integrity-gate.ts`: agrupa eventos de evaluación por participante y exige orden `submit`, `review`, `submit`, `review`...; el autor de cada `submit` debe coincidir con el participante; cada `review` debe proceder de otra persona. Cada `submission.revision` debe coincidir exactamente con el número de eventos de ese participante, aunque otras personas hayan enviado entregables intercalados. No se permite un evento huérfano para una persona sin `submission`.
- Para una entrega `submitted`, el último evento debe ser `submit` y `review === null`. Para `reviewed` y `needs_changes`, el último evento debe ser `review`, del `reviewerId` efectivamente registrado, y la conclusión debe coincidir con el estado de la entrega.
- El endurecimiento no cambia el contrato de mutación ni autoriza acciones nuevas. El método solo inspecciona snapshots. **Limitación residual:** el audit original registra acción y actor, pero no el resultado de revisiones históricas anteriores; solo se puede validar el resultado de la revisión final. Para acreditar rigurosamente que todo reenvío histórico fue precedido por `needs_changes`, el Frente 6 debe añadir `reviewOutcome` a cada evento de revisión en un nuevo contrato/migración antes de crear adaptadores productivos, o emitir un journal append-only explícito. No se simula una garantía que el modelo actual no puede demostrar.
- `tests/detroid-enterprise-integrity-gate.test.mjs`: se añadieron **9 regresiones** sobre auditorías atribuidas a personas equivocadas, eventos huérfanos, secuencias y revisiones incorrectas, reenvíos legítimos tras corrección y múltiples participantes.
- **Ejecución focalizada actual:** `node --experimental-strip-types --test tests/detroid-enterprise-integrity-gate.test.mjs` → **30/30 PASS**; `tsc --noEmit -p tsconfig.json` → **PASS** del espejo TypeScript acotado. Se tuvo que ajustar el contrato de prueba mínimo de `EvaluationSubmission.review` para incluir `reviewerId`, que sí existe en el archivo real del repositorio; el cambio del espejo no forma parte del repositorio Git.
- SHA Git de implementación publicada y probada: `9aa90add1e7a6829ea1258a35c3e899d5994b850`. SHA de pruebas: `7933e6f88f96d8aa02e24969d046d1bf7e06f248`; ambos se contrastaron con los blobs del repositorio.
- El total documental acumulado es **125 pruebas focalizadas diseñadas**; **solo 30 se ejecutaron en este ciclo**. No es certificación de CI, E2E, transacciones SQL ni aislamiento RLS real. Sin cambios a `detroid`, `main`, PR #262, Stripe, Supabase remoto ni producción.


## Cierre de la brecha de resultados históricos en auditoría

**Corrección adicional en la misma rama:** el evento `EvaluationAudit` de `lib/detroid/enterprise/evaluation.ts` registra ahora obligatoriamente el campo `reviewOutcome: 'reviewed' | 'needs_changes' | null`. En los eventos `submit` vale `null`; en los eventos `review` se deriva de la decisión validada del revisor, no de un estado calculado por el cliente. Se conserva junto al mismo write de journal, audit y requestId definido por el contrato transaccional.

`lib/detroid/enterprise/integrity-gate.ts` valida el orden de entregas/revisiones y el resultado de cada revisión: un nuevo `submit` solo puede seguir a `reviewOutcome='needs_changes'`. Rechaza aprobaciones seguidas de reenvío, conclusiones anteriores omitidas, resultados en eventos submit y desacuerdos entre revisión final y registro histórico.

Las **4 regresiones adicionales** se añaden a `tests/detroid-enterprise-integrity-gate.test.mjs`: hay **34/34 PASS** en el entorno focalizado local. Comprobación `tsc --noEmit -p /mnt/data/detroid_f4_security/tsconfig.json`: **PASS**, con interfaces reducidas que reproducen los tipos de las dependencias del repositorio. SHA del verificador `8c37dafb9fb22b15b9b666503f949d10a05053c4`; SHA de su test `35e1c6b99dd9bdca4c67cbedf12698fe998339f8`. Los hashes coinciden con el código ejecutado localmente.

La limitación declarada en la sección anterior sobre **ausencia del resultado de revisión histórica** queda resuelta en el contrato TypeScript **para registros creados con la nueva estructura**. En infraestructura real habrá que crear un esquema/versionado de eventos compatible; los registros antiguos sin `reviewOutcome` deben migrarse con evidencia o bloquearse, nunca inventar resultados. RLS, SQL transaccional y migraciones reales **siguen BLOCKED / NOT RUN**.

Total acumulado de casos focalizados definidos: **131** (incluye dos regresiones del servicio de evaluación añadidas para comprobar la persistencia de `reviewOutcome`, **no ejecutadas en esta sesión**). En el ciclo presente se ejecutaron **34 pruebas del verificador**, no las 131 juntas. No se corrió la suite integral ni un entorno QA remoto. No se modificó `detroid`, `main`, el PR #262 ni producción.

## Visibilidad de decisiones según estado de asignación

- **Defecto encontrado:** `team-simulation.ts` mostraba opciones de `learnerView` al actor asignado incluso si la asignación estaba `pending` o `closed`; `submit()` sí negaba la mutación, pero presentar decisiones inaplicables induce a error y expone opciones antes de activar la sesión.
- **Corrección en la rama exclusiva:** `lib/detroid/enterprise/seat-visibility.ts` incorpora `canShowTeamChoices(status,finished,node,actor,nodeActors)`, una política pura y fail-closed: exige `active`, `finished === false`, actor y nodo válidos, vínculo directo y propio en `nodeActors` (sin prototipos heredados). `team-simulation.ts` la usa para decidir si entrega las opciones públicas del motor; no se alteran `decide()`, `replay()`, los permisos server-side ni los contratos de persistencia.
- **QA realmente ejecutada en este ciclo:** 12/12 pruebas nuevas de la política; se volvieron a ejecutar además 34/34 de `integrity-gate` y 18/18 de `lineage-preflight` en sus respectivos entornos locales de dependencias reconstruidas: **64/64 PASS** combinadas. Chequeos `tsc --noEmit` focalizados de los tres subproyectos: **PASS**.
- **Pruebas de integración escritas pero NO ejecutadas:** dos regresiones agregadas a `tests/detroid-enterprise-team-simulation.test.mjs` para comprobar vistas pendientes y cerradas mediante `corporateTeamService` auténtico. Siguen pendientes junto con las dos regresiones de persistencia de `reviewOutcome` añadidas en el ciclo anterior.
- **Integridad de archivos comprobada:** el archivo local probado `seat-visibility.ts` tiene blob SHA `b5b85e4f34298a633815c331d16da046bff5af54`; su prueba SHA `5b51fc4f32fb144689cdb3030927df0ef56e0960`. Los SHA coinciden con los blobs GitHub en esta rama.
- **Totales documentales:** 131 pruebas anteriores definidas + 12 de la política + 2 del servicio = **145 pruebas focalizadas definidas** en el Frente 4. No equivale a 145 pruebas ejecutadas juntas ni a CI completa; solo **64 se ejecutaron en este ciclo**.
- **Bloqueos inalterados:** adaptadores PostgreSQL transaccionales, roles y RLS en Supabase, prueba de revocación dentro de la transacción, ejecución completa contra archivos/dependencias reales, reconciliación entre frentes, integración de UI y despliegue. No hubo cambios en `detroid`, `main`, PR #262, Supabase remoto, Stripe o producción.
- **Avance global Detroid:** mantener 27% hasta certificar integración.


## Endurecimiento de revocación durante lecturas asincrónicas

**Hallazgo:** las vistas de equipos y evaluaciones realizaban la autorización antes de lecturas remotas, pero podían devolver el resultado sin comprobar que el permiso seguía vigente. Un cambio de membresía o rol producido durante esas lecturas crea una ventana de exposición. La analítica ya ejecutaba revalidación previa a devolver el agregado; ahora las vistas corporativas aplican una pauta equivalente.

- `lib/detroid/enterprise/read-guard.ts`: `readWithFreshAuthorization(before, load, after)`, helper de solo lectura que niega la respuesta si la segunda autorización falla. La función no confiere permisos ni modifica el motor.
- `lib/detroid/enterprise/team-simulation.ts`: `authorizedRead()` valida acceso antes de consultar, recupera el journal y el escenario, y vuelve a consultar permisos/membresía y pertenencia a la asignación antes de devolver los datos. `contributions()` exige un último permiso explícito `read` justo antes de entregar un registro de atribución individual.
- `lib/detroid/enterprise/evaluation.ts`: `view()` verifica membresía activa o permiso `review` antes de cargar equipos y evaluaciones; tras la consulta, revalida el permiso y la condición de participante. La revocación intermedia bloquea la respuesta.
- Pruebas **realmente ejecutadas**: `tests/detroid-enterprise-read-guard.test.mjs` → **8/8 PASS**, `tsc --noEmit -p /mnt/data/f4-read-guard/tsconfig.json` → PASS. Blobs idénticos en GitHub y entorno de prueba local: helper `816c0bfd632352167b008dc532431144508276fd`, prueba `e3fe09d853a5401ecba181fb1b6bf0d4dade2bbd`.
- Pruebas de regresión **escritas pero NO ejecutadas**: se añadieron tres al servicio completo de equipos (`detroid-enterprise-team-simulation.test.mjs`) y tres al servicio completo de evaluaciones (`detroid-enterprise-evaluation.test.mjs`). Verifican revocación de participantes, administradores y revisores durante una lectura, así como el permiso final para historial de contribuciones.
- Se reejecutaron localmente las suites focalizadas disponibles: integridad 34/34, linaje 18/18, visibilidad 12/12 y read-guard 8/8; **72/72 PASS en cuatro entornos de dependencias reconstruidas**. Las cuatro comprobaciones aisladas de TypeScript pasaron. **No son 72 pruebas del repositorio completo en una única compilación**.
- Total de pruebas focalizadas documentadas en Frente 4: **159 definidas** (145 anteriores + 8 de helper + 6 de regresión de servicio); 6 nuevas de servicio siguen pendientes de ejecución, junto con las regresiones de servicio previas.

### Límite de garantía pendiente para Frente 6

Reautorizar tras un `await` reduce la ventana de divulgación, pero **no establece una instantánea transaccional ni sustituye RLS**. Un adaptador real debe leer filas con políticas RLS de organización/equipo/actor, comprobar pertenencia activa sin confiar en claims obsoletos y devolver datos desde un snapshot consistente. Persisten amenazas de revocación exactamente posterior a la comprobación, carrera entre lecturas, consultas administrativas sin autorización de detalle y datos heredados sin esquema de revisión histórica. No se ha creado ni aplicado SQL remoto.

**Control de cambios:** solo archivos de `lib/detroid/enterprise/`, `tests/detroid-enterprise-*.test.mjs` y este documento, en `feat/detroid-chat-04-corporativo`. No fusionar con `detroid`, ni desplegar. Avance global Detroid: **27% sin incremento hasta certificación**.


## Controles de revocación de permisos durante mutaciones transaccionales

**Hallazgo:** `editorialService.act`, `corporateTeamService.transact` y `corporateEvaluationService.mutate` comprobaban permisos al entrar en el trabajo transaccional, pero una carga asíncrona posterior (consulta de plantilla, búsqueda de escenario, validación de integrantes o consulta al catálogo formativo) podía continuar después de que el actor perdiera su autorización. Es una ventana TOCTOU; **la comprobación en aplicación no sustituye RLS SQL**.

**Correcciones aplicadas en esta rama aislada:**

- `lib/detroid/enterprise/evaluation.ts`: después de preparar la bitácora y antes del retorno de `EvaluationRepository.transaction`, vuelve a consultar `review` o la membresía activa del participante para abortar si ocurrió una revocación durante `training.findActivity` u otras esperas.
- `lib/detroid/enterprise/versioning.ts`: después de preparar el journal, antes de confirmar `EditorialJournalRepository.transaction`, revalida el permiso correspondiente a la acción (`edit`, `review` o `publish`). El `read` revalida `read` después de recuperar la versión y antes de devolverla.
- `lib/detroid/enterprise/team-simulation.ts`: antes de devolver `next` a `TeamJournalRepository.transaction`, revalida permiso `assign` del autor o su membresía cuando decide. En `create` y `activate` se vuelve a comprobar la membresía de **todos** los participantes, también los consultados primero.

**Regresiones añadidas en GitHub, aún sin ejecución del servicio íntegro:**

- 1 prueba en `tests/detroid-enterprise-evaluation.test.mjs`: revocación del revisor durante la consulta del catálogo; la transacción en memoria debe abortarse sin modificar el journal.
- 2 pruebas en `tests/detroid-enterprise-versioning.test.mjs`: autor revocado durante consulta de plantilla y durante lectura editorial.
- 2 pruebas en `tests/detroid-enterprise-team-simulation.test.mjs`: participante revocado durante carga de escenario y miembro anterior revocado durante la iteración del roster.

**Evidencia realmente reejecutada en este ciclo:** las pruebas locales focalizadas disponibles de `integrity-gate` (34/34), `lineage-preflight` (18/18), `seat-visibility` (12/12) y `read-guard` (8/8), **72/72 PASS**. Son copias o interfaces locales reconstruidas de las verificaciones anteriores; no contienen las tres mutaciones aquí actualizadas. Las 5 pruebas nuevas permanecen **NOT RUN**, no se cuentan como PASS. Se intentó clonar `Garciloga/codezero` en el entorno de ejecución, pero no dispone de resolución DNS para github.com; se verificaron archivos y se hicieron commits mediante el conector de GitHub. El build Next.js/CI del repositorio no se ejecutó.

**Total documental:** 159 pruebas focalizadas anteriores + 5 regresiones nuevas = **164 definidas**; no confundir esta cifra con pruebas ejecutadas juntas o certificación empresarial.

**Limitación para Frente 6:** incluso una comprobación final desde TypeScript deja una carrera inmediatamente posterior. El adaptador PostgreSQL debe ejecutar la verificación de permisos del actor y de pertenencias al equipo **dentro de la misma transacción y bajo el bloqueo/RLS adecuados**, y rechazar cualquier modificación entre autorización y commit. El contrato solo impone un requisito; hasta que existan y se prueben los adaptadores SQL, esta condición sigue **BLOCKED**. Probar dos conexiones concurrentes, revocaciones entre queries, permisos cross-org, commit/rollback de journal+auditoría+receipt, y fallos del catálogo o plantilla.

No hay nuevas migraciones, no hay escritura a Supabase remoto, no se tocó `detroid`, `main`, PR #262, Stripe ni producción. **Detroid global 27% de referencia**, sin aumento hasta integración y certificación verificables.


## Reconciliación con Frente 6 — inventario de hashes y test desbloqueado

### Inspección de integración a 27/10/2026

- Se consultaron de forma **solo lectura** los archivos de `feat/detroid-chat-06-integracion` y de esta rama. La rama integradora tiene trabajo propio, pero algunas versiones del núcleo corporativo son anteriores al endurecimiento de autorización de este frente. No se modificó la rama 06.
- Comparación desde el corte del integrador `44eda040cab7263d403087f6dc3f9fdbb6489b2f` a esta rama: **29 commits por delante**, 13 archivos en diferencia. Esto no significa que todos estén ausentes de la rama 06: se contrastaron hashes de blobs actuales.

| Recurso | Blob Frente 4 | Blob Frente 6 | Acción requerida |
|---|---|---|---|
| `enterprise/evaluation.ts` | `308b79b9ff5f17744bfdeaa9d0b9c14096d961a1` | `cff01571407d0a673df8c79264af2506913f2a95` | Reconciliar `reviewOutcome`, última autorización transaccional y autorización posterior a lectura |
| `enterprise/team-simulation.ts` | `a6dd8c63be2e1ce20d29c8f34a47da13a6ee2687` | `9d79933ddd3b2023dc2ef3a5bbeadc521736de67` | Reconciliar ocultación de decisiones en sesiones pendientes/cerradas y revalidaciones transaccionales y post-read |
| `enterprise/versioning.ts` | `c0e2936c2b184fef7b17b2f1565d928e2fa784ad` | `661b039e18a067739af53cec4638f180e2d73e0b` | Reconciliar autorización al final de mutación/lectura; no relajar separación de funciones |
| `enterprise/editor.ts` | `3a2c5b0dd5849a039974650156bb3c3e24165f38` | `e185d2ba679422bf699b031636864a75e1b40fdb` | **NO sobrescribir**: el Frente 6 introdujo endurecimientos propios y requiere prueba de compatibilidad de anclas |
| `enterprise/integrity-gate.ts` | `8c37dafb9fb22b15b9b666503f949d10a05053c4` | idéntico | Ya sincronizado: conservar |
| `enterprise/read-guard.ts` | `816c0bfd632352167b008dc532431144508276fd` | idéntico | Ya sincronizado: conservar |
| `enterprise/seat-visibility.ts` | `b5b85e4f34298a633815c331d16da046bff5af54` | idéntico | Ya sincronizado: conservar |
| `enterprise/access.ts`, `analytics.ts`, `lineage-preflight.ts` | idénticos | idénticos | No recopiarlos |
| `tests/detroid-enterprise-evaluation.test.mjs` | `9cff988d2b490dd7d90016bba880fda9c2108483` | `55b151e307d2d81dbc9d328c137b2fd91717371f` | Integrar nuevas regresiones y revisar fixtures de auditoría |
| `tests/detroid-enterprise-team-simulation.test.mjs` | `d7a783ea3b9027c82bf2e273e1b0df7d610d3fb6` | `5c9a25c47f16657d3ec5f9e77fa9a535c0678d9a` | Integrar nuevas regresiones, incluyendo corrección de fixture de escenario |
| `tests/detroid-enterprise-versioning.test.mjs` | `e4a581efef1e52c0adc35f8403e55d98de7f5ddb` | `b9854ce3e51381df8c0106360ebb0470ef48a4bd` | Integrar regresiones de revocación de autor |

### Desbloqueo concreto realizado en esta continuación

- `tests/detroid-enterprise-team-simulation.test.mjs`: se corrigió el `fixture()` para devolver `scenarios: scenarioSource`. Una prueba previamente redactada intenta acceder a `f.scenarios.version`, pero la fixture no exponía esa propiedad; esta prueba habría fallado con `TypeError` antes de ejercitar la revocación de membresía. Commit de corrección `93606f1080700a63883d617c15122559a18624b5`, blob nuevo `d7a783ea3b9027c82bf2e273e1b0df7d610d3fb6`.
- Esta corrección de fixture es verificable por inspección directa del código, **no** se debe reportar como PASS de ejecución. Continúa pendiente la suite completa con dependencias reales.

### Orden seguro de reconciliación para Frente 6

1. Integrar solo las diferencias necesarias de los tres servicios (`evaluation`, `team-simulation`, `versioning`) y sus tests, sin sustituir el editor divergente ni revertir integridad, linaje, privacidad o read-guard ya idénticos.
2. Ejecutar `node --test tests/detroid-enterprise-*.test.mjs` y `npm run typecheck` desde un checkout completo con la versión de Node/lockfile declarados. Diferenciar PASS/FAIL/BLOCKED por caso y asociar SHA. No se dispone de esos resultados en esta sesión: la CI oficial solo corre en pushes/PR hacia `main`, no en esta rama.
3. Correr el harness integrador `scripts/detroid-integration-qa.mjs` y pruebas cruzadas del propio Frente 6 antes de migraciones; no confundir paridad de blob con seguridad real.
4. Para nuevas tablas/journals, diseñar y verificar RLS, roles, membresía activa en la misma transacción, locking/CAS de revisión e idempotencia en PostgreSQL; seguir bloqueando cualquier producción, publicación, certificación o niveles automáticos hasta QA formal.

**Estado:** se completó inventario de diferencias entre ramas y se reparó una fixture de una prueba aún no ejecutada. No se fusionó ni se creó PR adicional. Detroid global permanece en el 27% de referencia hasta certificación técnica real.


## Seguridad P0 — concesiones incompletas no pueden escalar al ámbito organizacional

**27 de octubre de 2026, reconciliación y corrección de permisos:** se comprobó que el Frente 6 ya sincronizó byte por byte los servicios `evaluation.ts`, `team-simulation.ts`, `versioning.ts` y sus suites de evaluación/versionado. Su `editor.ts` es deliberadamente distinto y debe conservarse. La prueba `team-simulation.test.mjs` todavía necesita copiar la corrección de la fixture `scenarios:scenarioSource` desde el Frente 4.

**Defecto reproducido en `lib/detroid/enterprise/access.ts`:** el predicado `(grant.teamId === null || grant.teamId === resource.teamId)` equiparaba `undefined === undefined`; una fila incompleta que omitiera `teamId` podía autorizar una operación con recurso de nivel organización aunque faltara la declaración explícita `teamId:null`. Por otro lado, `laboratoryGrants:[null]` provocaba `TypeError` al consultar `grant.active`, en vez de una denegación uniforme. Se verificaron ambas conductas directamente contra una copia exacta del archivo anterior.

**Parche:** descartar los registros de concesiones nulos, primitivos o arrays, exigir `active:true`, misma organización, mismo actor y permiso correcto y admitir un alcance exclusivamente si `grant.teamId === null` (concesión organizacional explícita) **o** `grant.teamId` es un identificador válido no vacío que coincide exactamente con `resource.teamId`. Esta corrección no modifica los permisos de `owner` ni `admin`; la autorización sigue requiriendo identidad autenticada desde servidor y protección RLS en los adaptadores.

**Código probado y publicado:** `lib/detroid/enterprise/access.ts` blob `c59c5bb2886984e6dccae63f83c49c4e81694d08`; prueba `tests/detroid-enterprise-access-grant-boundaries.test.mjs` blob `cd40219c09d320cd281e36ba6e747190b01ff77d`. Ambos SHA fueron contrastados con los hashes `git hash-object` de los archivos ejecutados localmente.

**QA real en esta sesión:** `node --experimental-strip-types --test tests/*.test.mjs` sobre copias SHA-idénticas de `access.ts`, `read-guard.ts`, `seat-visibility.ts` y sus pruebas = **32/32 PASS**, 0 FAIL: 12 regresiones nuevas de límites de concesiones, 8 de lectura segura y 12 de visibilidad. `tsc -p tsconfig.json` focalizado = PASS usando un subconjunto fiel, reconstruido, de los contratos TypeScript; **no** se ejecutó `npm run typecheck` del repositorio completo. Comprobación adversaria de estado anterior: `missing teamId` autorizaba (`true`) y `grant:null` arrojaba `TypeError`; después del parche ambos devuelven `false`.

**Handoff P0 a Frente 6:** `lib/detroid/enterprise/access.ts` de la rama 06 aún tiene blob anterior `97337dff79193435318db29e2981290585296561`; actualizar selectivamente al blob corregido y añadir su suite nueva. No sobrescribir archivos empresariales que ya son idénticos en ramas 04/06. La suite de equipos en Frente 6 aún usa blob `60bf97ca039df74fb9507f183039dc3cd1a00ef5` frente al `d7a783ea3b9027c82bf2e273e1b0df7d610d3fb6` corregido.

**No afirmar certificación:** la copia local contiene únicamente tres módulos y sus pruebas, sin las rutas Next.js, adaptadores SQL, permisos PostgreSQL ni suite completa. La corrección de `mayUseLaboratory` reduce riesgo de acceso implícito, pero no sustituye RLS ni revocaciones atómicas. El recuento acumulado documental anterior era 164 tests focalizados; se suman **12** casos nuevos, total autoral **176**, pero **solo 32 se ejecutaron en esta sesión**. No fusionar, desplegar ni tocar `detroid`, `main`, Stripe o Supabase remoto. Avance global Detroid sigue **27%** pendiente de integración y certificación.


## Prevención de asignaciones empresariales sin cobertura de decisiones

**Fallo corregido:** `team-simulation.ts` comprobaba que al menos una plaza cubriera el nodo inicial, pero permitía que nodos posteriores con elecciones carecieran de participantes asignados con el rol ficticio requerido. Así, una simulación podía activarse y quedar bloqueada al avanzar. La validación de escenario del motor garantiza el grafo, no garantiza que los **asientos seleccionados para esa asignación** cubran todas sus decisiones.

**Implementación:** `lib/detroid/enterprise/role-coverage.ts` introduce `hasTeamActorCoverage()`, verificador puro y fail-closed del conjunto completo de nodos no terminales. Valida que exista al menos un actor ficticio **efectivamente asignado** que pueda tomar una decisión en cada nodo, incluidas ramas alternativas; no exige rol en nodos terminales, no acepta identificadores/estructuras malformadas ni claves heredadas del prototipo. La función no autoriza usuarios ni evalúa competencias.

`lib/detroid/enterprise/team-simulation.ts` invoca este verificador desde `validateSeats`, manteniendo primero la verificación previa de inicio `UNASSIGNED_START_NODE`. Si una etapa posterior no está cubierta, se rechaza la creación con `UNASSIGNED_TEAM_NODE`, antes de persistir la nueva asignación. No se cambió el motor Detroid ni la UI.

**Evidencia real de ejecución:** 14/14 pruebas nuevas en `tests/detroid-enterprise-role-coverage.test.mjs` (etapas posteriores, ramas alternativas, roles ajenos, nodo terminal, configuración nula, claves heredadas, duplicados, nodos inválidos), más 32/32 pruebas focalizadas previamente existentes de permisos, lectura y visibilidad. Total **46/46 PASS** bajo Node v22.16.0 con `--experimental-strip-types`. `tsc -p tsconfig-coverage.json` aislado: **PASS**. Blobs verificados con `git hash-object` y GitHub: `role-coverage.ts` `8edd5e29dddc1d83c080e7aa6843227ab02b2c3d`, test `d8d8fe45a7d84867597cf5ade7e19620668c1d99`.

**Regresiones de servicio aún NOT RUN:** se añadieron dos pruebas a `tests/detroid-enterprise-team-simulation.test.mjs` con `corporateTeamService` y `FIRST_CHAPTER`: (1) la etapa posterior `findings` no tiene responsable, (2) la rama alternativa `coordination` no tiene responsable. Ambas deben fallar en creación con `UNASSIGNED_TEAM_NODE` sin escribir journal, pero siguen pendientes de ejecución dentro del checkout completo. El blob de `team-simulation.ts` tras la modificación es `e60814623d5ace3b2ded68ff1fd602f9956794c2` y su suite es `3b2462f5a4f364ea0329f2ddcdcfe94b1ed65253`.

**Integración al Frente 6:** la rama integradora debe incorporar `role-coverage.ts`, invocación en `team-simulation.ts` y ambas suites; preservar su editor con ajustes propios y verificar que las plantillas publicadas tengan suficientes roles para cada etapa antes de asignar. No copiar a `detroid` ni activar UI/persistencia sin QA de integración. Revisar además carreras sobre revocaciones de integrantes y ejecución real de las transacciones bajo RLS.

**Recuento:** 176 casos focalizados documentados anteriores + 14 nuevos del verificador + 2 regresiones de servicio = **192 casos definidos**. Solo **46 ejecutados en este ciclo**; la cifra no es el resultado de `npm test`, CI, E2E ni PostgreSQL. No hay cambios a `main`, `detroid`, PR #262, producción, Stripe o Supabase remoto. Avance global Detroid **27%** de referencia, sin cambio.


## Verificación de integridad integral — rutas no transitadas y versión de auditoría

**Hallazgo:** tras impedir en `team-simulation.ts` que se creen asignaciones sin actor en cada nodo, el preflight `verifyCorporateIntegrity` seguía reejecutando exclusivamente la ruta ya transitada. Un snapshot corrupto podía indicar `compatible` aunque otra rama aprobada del mismo escenario careciera de responsable. Adicionalmente, la auditoría `TeamAudit` conserva `scenarioVersion` por evento, pero no se comparaba con la versión editorial/asignación vinculada.

**Código nuevo en esta continuación (solo Frente 4):** `lib/detroid/enterprise/integrity-gate.ts` ahora reutiliza `hasTeamActorCoverage` —la función ya existente en `role-coverage.ts`, sin crear un segundo algoritmo— para comprobar **todos los nodos no terminales** frente a los actores ficticios de los `TeamSeat` persistidos. El fallo devuelve `INVALID_TEAM_COVERAGE`. La validación de la auditoría también requiere que todos los eventos `create/activate/decide/close` declaren `scenarioVersion` idéntica a `assignment.scenarioVersion`, devolviendo `INVALID_TEAM_AUDIT` de otro modo.

**Regresiones añadidas** en `tests/detroid-enterprise-integrity-gate.test.mjs`: tres escenarios sobre ruta principal concluida con rama secundaria sin actor, la misma rama cubierta por actor asignado y ruta futura sin actor antes de activar; dos casos de auditoría con versión inconsistente u omitida. La fixture histórica de cuatro eventos se alineó con el contrato real `TeamAudit.scenarioVersion` para no producir falsos positivos.

**Estado de ejecución:** los cinco casos nuevos del verificador integral están **NOT RUN** en la suite completa, porque este entorno no dispone de un checkout íntegro ni acceso DNS para clonar el repositorio. Se ejecutaron **14/14 PASS** de `tests/detroid-enterprise-role-coverage.test.mjs` sobre archivo de fuente SHA-idéntico al publicado; el chequeo TypeScript aislado `tsc -p tsconfig-coverage.json --noEmit` también pasó. Esas 14 pruebas son de la función pura y **no prueban la integración** en `verifyCorporateIntegrity`.

**Blobs de integración nuevos (GitHub):** `integrity-gate.ts` `51f41d80153f82ab392b531a6eb375e1174ba7e7`; `tests/detroid-enterprise-integrity-gate.test.mjs` `dac34b1fdc11be61341729e8548a5bf2516d75f6`. Blobs reutilizados que sí se ejecutaron localmente: `role-coverage.ts` `8edd5e29dddc1d83c080e7aa6843227ab02b2c3d`; su suite `d8d8fe45a7d84867597cf5ade7e19620668c1d99`.

**Diferencia actual Frente 6:** `integrity-gate.ts` `8c37dafb9fb22b15b9b666503f949d10a05053c4` y su test `35e1c6b99dd9bdca4c67cbedf12698fe998339f8` están anteriores a este cambio; tanto `role-coverage.ts` como sus tests están ausentes en Frente 6. El integrador debe copiar o reconciliar conjuntamente la función, el import y ambas suites, junto con el chequeo de roles en `team-simulation.ts`; no copiar solo el verificador importando una ruta inexistente.

**Próxima certificación P0:** checkout real; `node --test tests/detroid-enterprise-integrity-gate.test.mjs tests/detroid-enterprise-role-coverage.test.mjs tests/detroid-enterprise-team-simulation.test.mjs`, `npm run typecheck`, pruebas de evaluación y journaling SQL bajo RLS. La validación no constituye autorización ni certifica persistencia, y no guarda snapshots. El total autoral pasa de **192** a **197 pruebas focalizadas definidas**, sin atribuir las cinco nuevas a PASS.

**Restricciones preservadas:** PR #262 sigue DRAFT; no modificar `main`, `detroid`, Stripe, Supabase remoto ni producción. Avance global Detroid de referencia: **27%** hasta QA de integración verificada.


## Bloque de corrección reproducida — revisión needs_changes

**Hallazgo reproducido contra el archivo original, sin mocks:** `inspectCorporateLineage()` solo validaba que la revisión humana correspondiera a todas las rúbricas y fuera firmada por otro actor cuando `submission.status==='reviewed'`. El estado válido `needs_changes` omitía esas comprobaciones, aceptando expedientes con `review:null`, rúbricas incompletas o duplicadas, revisor idéntico al participante e incluso `review.outcome` contradictorio.

**Prueba roja:** se recuperaron de GitHub `lib/detroid/enterprise/lineage-preflight.ts` (blob original `db8742681c98eada5522d7048da952acd29d98fb`) y `tests/detroid-enterprise-lineage-preflight.test.mjs` (blob `2412a4a622cb381af9217c5a565da26f1a854926`), se comprobaron con `git hash-object` y se ejecutaron `node --experimental-strip-types --test`. La batería original dio **18/18 PASS**; después de agregar seis regresiones, se detectaron **5 FAIL reales** (la sexta era el control positivo). No se modificaron las fixtures existentes.

**Parche mínimo:** ambas decisiones de revisión humanas (`reviewed` y `needs_changes`) pasan ahora exactamente por las mismas reglas de `review` obligatorio, `review.outcome` coherente con el estado, revisor distinto al participante y cobertura única/completa de las rúbricas aprobadas. `submitted` sigue exigiendo `review:null`. Se reutilizan los controles existentes, sin duplicar el motor ni cambiar la API de las revisiones.

**Prueba verde:** tras el parche, `node --experimental-strip-types --test tests/detroid-enterprise-lineage-preflight.test.mjs` devolvió **24/24 PASS**. `tsc -p tsconfig.json` para este archivo exacto con `strict:true` dio **PASS**. Los hashes publicados en GitHub coinciden byte a byte con los ejecutados localmente: `lineage-preflight.ts` `322cb1a119fdb9e3a662ee6aa77ad28cecec0f89`, test `afb2447ce92f26629be633f006f4ff2c5c235959`.

**Regresión conjunta realmente ejecutada:** se reunieron las 24 pruebas de linaje con las 46 pruebas focalizadas disponibles de concesiones, visibilidad, read-guard y cobertura de roles; `node --experimental-strip-types --test tests/*.test.mjs` en `/mnt/data/f4real` devolvió **70/70 PASS, 0 FAIL**. Los tests se ejecutaron sobre copias con hashes contrastados de los módulos puros, no sobre un checkout completo de Next.js ni adaptadores PostgreSQL.

**Entrega al integrador Frente 6:** incorporar solo la diferencia de `lib/detroid/enterprise/lineage-preflight.ts` y sus seis regresiones, manteniendo intactos los endurecimientos propios del editor. Después ejecutar las suites corporativas conjuntas con imports reales y `npm run typecheck`, y comprobar integridad de journals persistidos, RLS y aislamiento multiempresa. No afirmar que la validación de referencias es una prueba de autorización.

**Recuento documental del Frente 4:** 197 pruebas focalizadas anteriores + 6 nuevas = **203 definidas**; **70 ejecutadas conjuntamente en el entorno acotado en esta continuación**. El avance global Detroid continúa en **27% de referencia** hasta integración certificada. No se fusionó ni desplegó, no se tocó `main`, `detroid`, PR #262, Stripe ni Supabase remoto.


## Integridad P0 — evidencia corporativa completa y saneada

**Hallazgo reproducido contra el blob anterior de `lineage-preflight.ts`:** el verificador contrastaba la titularidad de referencias `decisionSequences`, pero aceptaba entregables de evaluación con `kind` ausente o desconocido, `body` ausente, demasiado corto, excesivo, con caracteres de control o con correos/enlaces. También permitía `deliverables: []` y más de 8 entregables, contrarios al contrato de `corporateEvaluationService.cleanDeliverables`. Una persistencia alterada podía pasar el preflight sin tener evidencias válidas; el chequeo debe fallar cerrado.

**Corrección mínima en `lib/detroid/enterprise/lineage-preflight.ts`:** exigir por presentación al menos 1 y máximo 8 entregables; por entregable `kind` de tipo cadena y en `analysis | reflection | action_plan`, `body` normalizado para longitud en codepoints de 20 a 3000, rechazo de controles/formato/etiquetas/indicadores de contacto (correo, enlaces, teléfono) y máximo 25 referencias de decisiones. Se conservan comprobaciones anteriores de ID, duplicados, titularidad de secuencias, tenant y revisión humana en estados `reviewed`/`needs_changes`. No se cambió el servicio de evaluación, su contrato HTTP, la emisión de certificaciones ni el motor Detroid.

**Prueba roja verificable:** se copiaron archivos exactos de GitHub al entorno local `/mnt/data/f4_evidence`, con hashes Git corroborados. Suite de linaje original: **24/24 PASS**. Tras actualizar la fixture con `kind` y `body` válidos y sumar 7 casos adversarios/positivos, el código anterior entregó **25 PASS / 6 FAIL** (31 pruebas), evidenciando la brecha. Se añadió además un octavo caso de tipo de evidencia fraudulento con `toString` y se exigió `typeof kind === 'string'` para evitar coerción.

**Prueba verde y evidencia de integridad:** Suite ampliada del mismo archivo: **32/32 PASS**, y cinco suites focalizadas conjuntas (linaje, permisos de laboratorio, read-guard, visibilidad de asiento y cobertura de roles): **78/78 PASS / 0 FAIL** con `node --experimental-strip-types --test tests/*.test.mjs` en Node v22.16. `tsc --noEmit -p tsconfig.json` focalizado, strict: **PASS**. Fuente publicada/probada blob SHA `d7a677713fc57d208255b516325cf16ce6eb0774`; suite publicada/probada blob SHA `827ef0d2ee2ad35f3a9309d11cd340fe68748d01`. Ambos coinciden con `git hash-object` local.

**Frente 6 requiere reconciliación:** `lib/detroid/enterprise/lineage-preflight.ts` en rama 06 conserva blob `db8742681c98eada5522d7048da952acd29d98fb`; la versión con controles ampliados no está sincronizada. Importar cambios y tests desde la rama 04 sin reescribir el editor divergente. Ejecutar luego `node --test tests/detroid-enterprise-*.test.mjs`, `npm run typecheck` y pruebas de persistencia PostgreSQL/RLS con snapshots consistentes multiempresa. El preflight sigue siendo compatibilidad en memoria, NO una política de autorización ni un certificado de seguridad.

**Recuento de autoría:** 203 casos focalizados anteriores + 8 nuevos = **211 definidos**, de los cuales **78 fueron ejecutados conjuntamente en este ciclo** en un subconjunto exacto de archivos, no en el checkout Next.js completo. PR #262 DRAFT, sin fusiones ni despliegues. No modificar `detroid`, `main`, Stripe, producción ni Supabase remoto. Por falta de QA integral, avance global Detroid permanece en la referencia **27%**.


## Integridad temporal de auditorías — publicación, equipo y revisión

**Riesgo:** la comprobación estructural verificaba `audit.sequence` y las transiciones, pero ignoraba `at`: un expediente con cierre cronológicamente anterior a su creación, o revisión humana anterior al cierre de la asignación, podía superar las comprobaciones de orden lógico. El control temporal se añadió como validación de consistencia para snapshots sintéticos/inmutables, no como sustituto de autorización del actor ni de RLS.

**Implementación aislada:** `lib/detroid/enterprise/audit-timeline.ts` contiene `inspectCorporateAuditTimeline(publishedAt,teamAudit,evaluationAudit?)`. Comprueba que los valores `at` sean instantes UTC ISO 8601 con fecha de calendario real y precisión hasta milisegundos, que la creación y todas las acciones del equipo ocurran después o al publicarse el escenario y en orden no decreciente, y que la entrega y revisión se hagan después de cerrar la asignación y en orden no decreciente. Se admiten instantes idénticos (reloj de prueba congelado). Devuelve únicamente flags genéricos `teamValid`/`evaluationValid`, sin divulgar datos de usuarios.

**Integración:** `lib/detroid/enterprise/integrity-gate.ts` llama al helper después de confirmar el enlace básico del snapshot; los errores se suman a `INVALID_TEAM_AUDIT` o `INVALID_EVALUATION_AUDIT`, sin agregar códigos identificables. `tests/detroid-enterprise-integrity-gate.test.mjs` recibió seis regresiones (creación anterior a publicación, cierre anterior a decisión, entrega anterior a cierre, revisión anterior a entrega, fecha ausente/imposible, tiempos idénticos permitidos). La fixture anterior fue alineada al contrato real `TeamAudit.at`/`EvaluationAudit.at`, y a la última versión del contrato de evidencia (`kind` y `body`).

**Ejecución efectuada en esta sesión:** `tests/detroid-enterprise-audit-timeline.test.mjs` → **14/14 PASS** en Node 22.16.0; comprobación estricta TypeScript focalizada → **PASS**. Se ejecutaron también las cinco baterías focalizadas existentes (`access-grant-boundaries`, `lineage-preflight`, `read-guard`, `role-coverage`, `seat-visibility`) con el nuevo helper: **92/92 PASS**, 0 FAIL. Los archivos de esos módulos coinciden por SHA Git con los publicados. **La prueba combinada NO incluye aún `tests/detroid-enterprise-integrity-gate.test.mjs` ni `npm test` completo.** Los seis casos nuevos de servicio siguen NOT RUN, como el resto de las regresiones de integración aún sin checkout real.

**SHA de blobs:** nuevo helper `70aff5078bae7b38c0da5dc286b60f9e9eabd4fc`; nueva suite `b88ce64fb8984fb924104c5e783077f1b35f07ff`; `integrity-gate.ts` actualizado `a9248c847a195a511e4c1d31d3ecb2c2ca721d1d`; su suite ampliada `bdafe9cc0501a99f23c13f75e1a6b1f13ee973f0`. Confirmados en GitHub. La suite del verificador de integridad tiene 45 tests redactados en total, aún pendientes de ejecución contra el árbol real completo.

**Diferencia respecto de Frente 6:** el helper y suite temporal todavía están ausentes; `integrity-gate.ts` en 06 conserva `8c37dafb9fb22b15b9b666503f949d10a05053c4`, y la suite `35e1c6b99dd9bdca4c67cbedf12698fe998339f8`. Integrar conjuntamente los nuevos imports con `role-coverage.ts` y su suite, reconciliando los endurecimientos previos en vez de sustituir archivos sin revisión. El integrador debe ejecutar los 45 tests del verificador completos contra su árbol, más SQL/RLS y controles de concurrencia.

**Contrato operativo pendiente:** los relojes de los adaptadores de producción deben emitir UTC ISO; el servicio de equipos/evaluaciones hoy solo exige `Date.parse` finito. Alinear este contrato antes de activación para no crear journals válidos para un servicio y rechazados por el verificador. La cronología por sí sola no prueba que los relojes sean confiables ni que los datos se mantengan inmutables.

**Total documental Frente 4:** 211 tests focalizados anteriores + 14 temporales + 6 nuevas regresiones de integridad = **231 pruebas definidas**, de las cuales **92 se ejecutaron conjuntamente en el subconjunto local**. No se ha realizado checkout integral de Next.js, ni migraciones o RLS. El PR #262 sigue DRAFT, sin fusión ni despliegue. Avance global Detroid de referencia **27%**.


## Reconciliación de tiempos de entrega y revisión con auditoría

**Fallo comprobado:** el preflight temporal validaba la secuencia y la fecha de los eventos en `EvaluationAudit.at`, pero NO comprobaba que `EvaluationSubmission.submittedAt` ni `EvaluationSubmission.review.reviewedAt` coincidieran con los eventos de auditoría asociados a ese participante. Por tanto, un registro alterado podía conservar eventos cronológicamente correctos y presentar fechas falsas de entrega o revisión humana.

**Cambio exacto:** `audit-timeline.ts` amplía `inspectCorporateAuditTimeline(publishedAt,teamAudit,evaluationAudit?,evaluationSubmissions?)` con el argumento opcional de presentaciones; conserva la API de 3 argumentos para las verificaciones puras existentes. Cuando se suministran las presentaciones, exige que (a) cada participante figure una sola vez, (b) exista su evento de entrega, (c) `submittedAt` coincida con el último `submit` de dicho participante, (d) el estado `submitted` termine con una entrega sin revisión, y (e) los estados `reviewed`/`needs_changes` terminen con `review` y `review.reviewedAt` exactamente igual al instante auditado. Acepta registros intercalados de varias personas y reenvíos permitidos. Devuelve solo los flags de integridad, sin exponer contenido personal.

**Punto de integración:** `lib/detroid/enterprise/integrity-gate.ts` ahora pasa `evaluation?.submissions` al verificador temporal. Se actualizaron las fixtures de `tests/detroid-enterprise-integrity-gate.test.mjs` para incluir `submittedAt` y `reviewedAt` reales, ajustar los ciclos de reenviar y volver a revisar y conservar el reloj congelado. Se añadieron 3 casos integrados de fecha de entrega falsificada, fecha de revisión falsificada y ausencia de timestamps.

**TDD reproducido realmente (Node v22.16.0, archivos exactos):** en `/mnt/data/f4_chronology_red`, la fuente previa `audit-timeline.ts` blob `70aff5078bae7b38c0da5dc286b60f9e9eabd4fc` con la suite nueva arrojó **17 PASS / 4 FAIL** de 21 pruebas temporales. Con fuente corregida blob `266416b0bc162c9e0a8af12d5fbd1b97c08286af` y su test blob `999b84799582b6e302e2a351250adb5d0af1a7f5`, **21/21 PASS**. Ejecución combinada de las seis suites puras/locales (`audit-timeline`, `access-grant-boundaries`, `lineage-preflight`, `read-guard`, `role-coverage`, `seat-visibility`): **99/99 PASS, 0 FAIL**. `tsc -p tsconfig-timeline.json --noEmit` con `strict:true`: PASS. Los blobs local/GitHub se compararon por SHA idéntico.

**Límite de certificación:** las tres nuevas pruebas `integrity-gate` están escritas pero **NOT RUN** con sus dependencias completas; ese archivo suma **48 casos pendientes de ejecución en un checkout integral**. Tampoco se ejecutaron Next.js build, CI ni SQL/RLS; el control de fechas no confirma que las fuentes de tiempo remotas sean confiables. El adaptador SQL deberá conservar `submittedAt` y `reviewedAt` idénticos a los timestamps de sus eventos bajo la misma transacción.

**Hashes de entrega al Frente 6:** helper actualizado `266416b0bc162c9e0a8af12d5fbd1b97c08286af`; suite del helper `999b84799582b6e302e2a351250adb5d0af1a7f5`; verificador integrado `901cd1f3b79c1ec2b751f0f1224790437fd20f3c`; su suite con fixtures corregidas `65a8e550ebd16ebb80d8dd6a17b770855c0a071d`. Copiar/reconciliar conjuntamente, incluyendo dependencias previas (`role-coverage.ts`, `lineage-preflight.ts`), no solo el import nuevo; ejecutar 48 casos más las demás suites y RLS PostgreSQL, sin sobrescribir el editor de Frente 6.

**Recuento autoral:** 231 pruebas focalizadas documentadas antes + 7 pruebas puras + 3 integradas nuevas = **241 definidas**; **99 ejecutadas conjuntamente** en entorno local acotado, no una certificación del proyecto. PR #262 permanece DRAFT y no se ha fusionado/desplegado. No se modificaron `detroid`, `main`, Stripe, producción ni Supabase remoto. Avance global Detroid de referencia: **27%**, pendiente de QA integral.


## P0 — expediente de evaluación vacío o sin auditoría no es una ausencia legítima

**27 de octubre de 2026 — defecto reproducido y resuelto.** Una simulación cerrada puede legítimamente no contar todavía con `evaluation`; por ello la ausencia del journal (`null`/`undefined`) sigue siendo compatible. En cambio, cuando ya existe un objeto `evaluation`, su repositorio transaccional solo lo puede haber creado mediante al menos una primera entrega, nunca con `submissions:[]` y `audit:[]`. Los controles anteriores trataban ese registro imposible como compatible: `inspectCorporateLineage()` no exigía ninguna presentación y `inspectCorporateAuditTimeline()` aceptaba arrays explícitamente vacíos o presentaciones sin auditoría.

**Prueba roja real:** se ampliaron las suites originales de `lineage-preflight` y `audit-timeline` con cinco nuevos casos de prueba. Antes del parche, **4 FAIL / 54 PASS** (58 casos combinados); se reprodujeron (1) journal persistido vacío en linaje, (2) objeto de journal vacío distinto de ausencia, (3) auditoría vacía con presentaciones vacías, (4) presentaciones presentes con auditoría ausente. El quinto caso positivo exige no bloquear la ausencia legítima del journal.

**Corrección mínima:** `lib/detroid/enterprise/lineage-preflight.ts` devuelve `INVALID_SUBMISSIONS` si existe `evaluation` pero `evaluation.submissions.length === 0`. `lib/detroid/enterprise/audit-timeline.ts` ahora rechaza listas explícitas de auditoría vacías; si no se aporta auditoría, solo permite una evaluación realmente ausente (`evaluationSubmissions == null`). Se conservan las demás comprobaciones de secuencia, fechas, revisión humana y aislamiento organizacional. No se modifican repositorios SQL ni los servicios.

**Ejecución verde y trazabilidad:** ambos módulos y sus suites fueron publicados desde copias locales y verificados por **igualdad exacta de SHA de blob Git**. `node --experimental-strip-types --test tests/*.test.mjs` sobre las seis suites focalizadas de `/mnt/data/f4real`: **104/104 PASS, 0 FAIL**, con `tsc -p tsconfig.json --noEmit` focalizado PASS (Node v22.16.0). No es una ejecución de `npm test` del checkout integral de Garciloga.

**Blobs de entrega al Frente 6:** `lineage-preflight.ts` `54f7d2b8580cadcbc72b664da239f9680635b4ca`; `tests/detroid-enterprise-lineage-preflight.test.mjs` `c7e32470791cb159cdd640ac58d69313c36ce880`; `audit-timeline.ts` `19a38607491baf806d90085d6debb65781941bd0`; `tests/detroid-enterprise-audit-timeline.test.mjs` `6d96edefa6d93b25ab76beae33d4d1d9196c21c2`. Reconciliar los cuatro en conjunto, mantener intacta la rama integradora y después ejecutar todas las suites corporativas, `npm run typecheck` y RLS/transacciones reales.

**Recuento de autoría:** 241 tests focalizados documentados previos + 5 nuevos = **246 definidos**; **104/104** de los módulos puros/locales se ejecutaron conjuntamente en esta continuación; el resto, incluido `integrity-gate` con dependencias reales, sigue **NOT RUN**. No se ha fusionado ni desplegado, y PR #262 sigue DRAFT. Avance global Detroid de referencia **27%**, pendiente de certificación.


## P0 — integridad del contenido de revisiones humanas

**27 de octubre de 2026 · Frente 4.** El preflight `inspectCorporateLineage` ya validaba la vinculación de rúbricas y el revisor, pero no comprobaba el contenido almacenado dentro de la revisión. Se podía marcar un expediente `reviewed` o `needs_changes` como compatible aun con `notes` ausentes, `finding:'certified'` inventado, observaciones vacías, notas de aprendizaje malformadas, actividades duplicadas o recomendaciones fuera de los límites del servicio real de evaluación.

**Prueba roja reproducida:** checkout acotado `/mnt/data/f4real` (archivos locales comprobados contra hashes de GitHub); suite original de linaje **34/34 PASS**. Con ocho nuevos casos adversarios y positivos, el verificador anterior generó **35 PASS / 7 FAIL** de 42 casos. El octavo control positivo aseguró compatibilidad de un registro completo. La falla no es un fallo de base de datos ni una certificación automática; es una omisión del validador de registros persistidos.

**Parche único de código:** `lib/detroid/enterprise/lineage-preflight.ts` incorpora `validReviewText` y `validReviewPayload`. Exige `notes` de 20 a 1200 caracteres; cada `rubricFinding` debe indicar `finding` entre `supported/partial/not_supported` y `observation` entre 12 y 800 caracteres; `learningNotes` es lista de máximo 8 entradas de 12 a 600 caracteres; `developmentActions` es lista de máximo 8 actividades, IDs válidos, sin duplicados y justificación entre 12 y 500 caracteres. Rechaza controles Unicode, marcadores de etiquetas, contactos y enlaces de los textos con el mismo patrón ya utilizado por el servicio de evaluación. Conserva la correspondencia de todas las rúbricas y exige el mismo contrato tanto para `reviewed` como para `needs_changes`. No se reconsulta el catálogo dentro de este verificador: la actividad y su vigencia se verifican en el servicio de evaluación y deben asegurarse con claves foráneas/restricciones del adaptador SQL.

**Ejecución verde:** 42/42 pruebas de linaje y **112/112 PASS** al ejecutar conjuntamente las seis suites puras/locales `access-grant-boundaries`, `audit-timeline`, `lineage-preflight`, `read-guard`, `role-coverage`, `seat-visibility` con Node v22.16.0 (`--experimental-strip-types`). `tsc --noEmit -p tsconfig-timeline.json` estricto: **PASS**. Ambos blobs GitHub coinciden exactamente con los archivos ejecutados: `lineage-preflight.ts` `d3e2340040145d1697fee84a9b38e7f0fc01ef0b` y `tests/detroid-enterprise-lineage-preflight.test.mjs` `f00ca427955a853f6e280161932660b5334209e8`.

**Deuda de ejecución de integración:** se actualizó la fixture en `tests/detroid-enterprise-integrity-gate.test.mjs` para que el review inicial incluya `notes`, `finding`, `observation`, `learningNotes` y `developmentActions` válidos, blob `3976c5d100adc89f5d60e53a734737076292b498`. **Sus 48 pruebas NO fueron ejecutadas en este ciclo**: el checkout local no contiene todos los archivos reales del motor/versión/editor y la descarga directa del repositorio no funciona en este entorno. No usar la cifra 112 como certificación de `integrity-gate`, PostgreSQL, RLS, CI o E2E.

**Entrega a Frente 6:** reconciliar ambos archivos de linaje y la fixture integral junto con los hardenings previos de cronología, permisos y cobertura de actores. Después ejecutar suite corporativa completa, typecheck del monorepo, integración PostgreSQL transaccional, aislamiento por tenant y revisión humana sin autocertificación. No fusionar ni desplegar desde este frente.

**Recuento documental:** de 246 casos definidos anteriores se añaden ocho, total **254 casos focalizados documentados**, con **112 PASS ejecutados conjuntamente en este ciclo**. El PR #262 permanece DRAFT y el avance global Detroid se conserva en la referencia **27%** hasta certificación real.

## Maestro 3 · 27 oct 2026 — primera ejecución en checkout integral

**Contexto:** primer clon real de `Garciloga/codezero` con dependencias (`npm ci`, Node 22.23.4). Rama `feat/detroid-chat-04-corporativo`, base `97d181a`. Las cifras "definidas / NOT RUN" de ciclos previos quedan sustituidas por esta ejecución.

**Resultados reales:** `tsc --noEmit` **0 errores**. `node --experimental-strip-types --test tests/*detroid*.test.mjs` → antes del cambio **384 PASS / 2 FAIL**; después **387/387 PASS** (33 archivos, incluye `integrity-gate` con dependencias reales).

**Análisis de las 2 fallas (no eran huecos de seguridad):** ambos snapshots ya se bloqueaban, pero en `lineage-preflight`, que corre primero y colapsa a `INVALID_LINKS`:
- `rejects closed assignment before graph terminal`: el fixture borraba las decisiones pero dejaba una entrega con `decisionSequences:[1]` → `INVALID_SUBMISSIONS`. Se aísla el caso (`evaluation=null`) para que llegue a `INVALID_CLOSURE`, y se añade un caso nuevo que fija el bloqueo de linaje con entrega colgante.
- `rejects an invalid needs_changes outcome…`: el linaje lo rechaza como `INVALID_REVIEW_RUBRICS`. La aserción ahora exige ese motivo exacto y `blocked/INVALID_LINKS` del gate.
El código de `integrity-gate.ts` no cambia: sigue fallando cerrado.

**Deuda documentada:** el gate oculta el motivo de linaje tras `INVALID_LINKS`. Para dashboards/soporte conviene exponer `lineageFailures` en un contrato v2 (cambio de forma; requiere acuerdo con maestro 4).

**Suite global:** timeout a 280 s; 3 fallas ajenas a Detroid, idénticas en la rama 03 (marca, menú, traducciones).

**Sigue BLOCKED:** adaptadores SQL transaccionales, RLS, revocación atómica y concurrencia real; ninguna migración remota ejecutada. PR #262 DRAFT, sin merge ni despliegue.

## Maestro 3 · 27 oct 2026 — recomendaciones formativas por equipo (contrato v1)

**Requisito real atendido:** punto 9 del laboratorio corporativo. No existía agregado por equipo; solo `developmentActions` individuales dentro de revisiones humanas (`evaluation.ts`) y métricas organizacionales (`analytics.ts`). Se reutilizan ambos; no se creó motor académico ni catálogo nuevo.

**Nuevo:** `lib/detroid/enterprise/team-recommendations.ts` — contrato `detroid.enterprise.team-recommendations/v1`.
- Fuente: solo acciones de desarrollo **escritas por un revisor humano** (`reviewed` o `needs_changes`) en un snapshot mensual sellado de un equipo (`SealedTeamReviewSource`, RLS en servidor, sin filas ni filtros del cliente).
- Privacidad: misma regla k=5 de `disclosureSafeRate` (población sugerida y complementaria ≥5, denominador ≥10, redondeo a 10 %, 0 % y 100 % suprimidos). Máx. 5 ítems. Nunca salen IDs de personas, revisores, asignaciones, notas, justificaciones ni conteos exactos.
- Catálogo: solo actividades existentes y activas (`CorporateTrainingCatalog`); retiradas se descartan; caída del catálogo → falla cerrada.
- Fallos cerrados: filas de otra empresa u otro equipo abortan el reporte (no se filtran); autorrevisión, outcome incoherente, revisión sobre `submitted`, periodo no cerrado o sello inválido → error. Miembros que ya salieron del equipo no cuentan.
- Autorización: permiso `review` con alcance de equipo (no basta `read`), revalidado después de la lectura; revocación intermedia bloquea.
- Garantías en la salida: `requiresHumanDecision`, sin asignar, sin inscribir, sin otorgar competencias, no es evaluación laboral, solo simulación.

**Pruebas:** `tests/detroid-enterprise-team-recommendations.test.mjs` **10/10 PASS**; suite Detroid **397/397 PASS**; `tsc` 0 errores.

**Contrato con Frente 03 (competencias) — pendiente, NO conectado:** v1 entrega `activityKey` sin competencias. Una v2 podrá añadir `competencyKeys` solo si se resuelven desde la **matriz canónica** de la rama 03 (`competency-coverage` / `learning-recommendations`) mediante un puerto versionado `CompetencyCatalogPort`, sin copiar la matriz ni crear un segundo motor. Las sugerencias de equipo jamás se convierten en evidencia verificada: a lo sumo, señal candidata que exige el proceso de revisión de 03.

**Para maestro 4:** modelo de presentación = `TeamRecommendationReport`. Mostrar `status: 'suppressed'` como "datos insuficientes para proteger la privacidad", nunca como cero.

**BLOCKED:** adaptador SQL de `getSealedTeamReviews`, sello inmutable, RLS por equipo y prueba de revocación concurrente. Sin migraciones remotas.

## Integración local 03 + 04 — team-recommendations v2 (27 oct 2026)

**Rama:** `local/detroid-integracion-03-04` (solo local, **no empujada**). Parte de `04` en `05b7420` y fusiona `03` en `fca5096`, sin conflictos. Ninguna de las dos ramas originales fue modificada.

**Conexión:** `lib/detroid/enterprise/team-recommendations.ts` añade `enrichTeamRecommendations` y `teamRecommendationServiceV2` (contrato `detroid.enterprise.team-recommendations/v2`). v1 queda intacta.
- v2 toma el reporte v1 ya autorizado y k-seguro y agrega `competencyKeys` resueltas por `CompetencyCatalogPort` desde la matriz canónica. No hay copia de la matriz.
- Las actividades que el catálogo de competencias ya no resuelve se descartan; nunca se inventan.
- Un puerto de otra organización o con revisiones inconsistentes se rechaza.
- `assertCurrent` detecta deriva entre lectura y respuesta. Hay una tercera revalidación del permiso `review` del equipo después de leer el puerto.
- La salida mantiene `awardsCompetency:false` y marca `provenance` (contrato, `matrixRevision`, `catalogRevision`).

**Pruebas en árbol integrado:** `tests/detroid-integration-team-recommendations-v2.test.mjs` **6/6 PASS**. Suites Detroid combinadas **644/644 PASS** (los archivos compartidos cuentan una vez). `tsc` 0 errores.

**Pendiente para fusionar de verdad:** decidir la estrategia (merge de 03 en 04, o ambas hacia una rama de integración en remoto) y correr CI. **BLOCKED:** lectores SQL/RLS de revisiones selladas y catálogo por organización, y la prueba de revocación concurrente. Sin migraciones remotas.
## Maestro 3 · 27 oct 2026 — persistencia SQL + RLS (draft, validado localmente)

**Archivo:** `supabase/drafts/2026-10/20261027220000_detroid_laboratory_rls_draft.sql`. Está en `drafts/`, **no** en `migrations/`: no se aplica a ningún entorno. No se ejecutó nada contra Supabase remoto.

**Contenido:**
- `codezero_private.laboratory_grants`: permisos explícitos por organización, opcionalmente por equipo. Sin permisos implícitos.
- `codezero_private.lab_may(org, team, permiso)`: réplica SQL de `mayUseLaboratory`. Exige perfil activo, organización activa y membresía activa; `owner`/`admin`, o un grant activo del permiso exacto con alcance de organización o del mismo equipo.
- `detroid_evaluation_journals`, `detroid_evaluation_audit`, `detroid_team_review_seals` con RLS: solo lectura para quien tenga `review` en ese equipo. Los usuarios no pueden escribir directo; auditoría y sellos son inmutables por trigger; una cohorte sellada no se puede modificar.
- `detroid_record_evaluation_review`: en una sola transacción hace bloqueo de fila, revalidación de permisos **después** del bloqueo, compare-and-swap de revisión, idempotencia por `request_id` + huella, y auditoría. Errores uniformes `NOT_FOUND` para evitar sondeo entre empresas.
- `detroid_sealed_team_reviews`: implementación SQL de `SealedTeamReviewSource`; solo cohortes selladas, solo miembros activos, `sealedAt` en UTC ISO con milisegundos.

**Validación real:** `npm run test:detroid-db` (PGlite en memoria) → **14/14 PASS**. Primera ejecución: FAIL — las políticas RLS no podían evaluar `lab_may` porque se le había revocado `EXECUTE` a todos. Corregido con `grant execute … to authenticated`; la función solo responde sobre el propio `auth.uid()`.

**Sigue BLOCKED antes de mover a `migrations/`:**
- RPCs de escritura para entregas, asignaciones de equipo (crear, activar, decidir, cerrar) y sellado (solo owner/admin).
- Prueba de revocación concurrente con dos conexiones reales; PGlite es de una sola conexión.
- El servidor debe llamar con el JWT del usuario, nunca con `service_role`.
- Revisión por un DBA.

## Maestro 3 · 27 oct 2026 — RPCs de escritura (draft, validado localmente)

**Mismo draft** `supabase/drafts/2026-10/20261027220000_detroid_laboratory_rls_draft.sql`; sigue fuera de `migrations/`.

**Corrección de seguridad en la revisión:** `detroid_record_evaluation_review` aceptaba que un revisor con permiso revisara su propia entrega, y revisiones sin entrega pendiente (TypeScript sí lo impedía). Ahora recibe `p_participant`, rechaza autorrevisión y exige que el último evento de ese participante sea `submit`. La auditoría guarda `participant_id`.

**Nuevo:**
- `lab_team_member`: membresía activa al equipo (perfil, organización, membresía y fila en `organization_team_members`).
- `detroid_team_assignments` + `detroid_team_assignment_seats` + `detroid_team_assignment_audit`, con RLS: lectores del laboratorio ven las asignaciones del equipo; un participante ve solo las suyas y solo su asiento. Asientos y auditoría inmutables.
- `detroid_apply_team_command` (`create`/`activate`/`decide`/`close`): bloqueo por equipo y por asignación; `assign` para gestionar, asiento + membresía activa para decidir; máquina de estados en SQL; el agregado enviado por TS debe coincidir con estado, revisión y alcance; mes de cohorte con reloj del servidor; idempotencia y compare-and-swap; cohorte sellada inmutable; asientos revalidados al crear y activar.
- `detroid_submit_evaluation`: solo quien tiene asiento en una asignación cerrada, para sí mismo; una vez, y reenvío solo tras `needs_changes`.
- `detroid_seal_team_cohort`: solo owner/admin activos, mes UTC ya terminado, sin asignaciones abiertas; sellar dos veces falla.

**Reparto de responsabilidades:** TS valida el grafo del escenario con el motor compartido y el contenido de entregas/revisiones; SQL garantiza aislamiento, permisos, estado, versiones, idempotencia y auditoría bajo concurrencia.

**Validación:** `npm run test:detroid-db` → **24/24 PASS** (PGlite en memoria). Durante el ciclo, una prueba propia estaba mal planteada (cerrar una asignación activa de un mes sin sellar es válido); se corrigió para atacar el mes sellado.

**Sigue BLOCKED:** el adaptador TS que llame a estos RPC con el JWT del usuario, la prueba de revocación concurrente con dos conexiones reales y la revisión de un DBA.

## Maestro 3 · 27 oct 2026 — adaptador Supabase + prueba TS↔SQL real

**Fuga corregida en el draft SQL:** la política de `detroid_team_assignments` permitía a un participante leer el agregado completo con su JWT: identidades de compañeros y razones literales que `learnerView` oculta a propósito. Ahora solo leen la tabla quienes tienen `read` del laboratorio. Prueba ajustada: el participante ve `[]`.

**Nuevo:** `lib/detroid/enterprise/supabase-laboratory-store.ts`
- `supabaseTeamJournalRepository`, `supabaseEvaluationRepository` y `supabaseSealedTeamReviewSource` implementan las interfaces existentes sin cambiar los servicios.
- Patrón: lectura con RLS → paso puro del servicio → RPC que reautoriza bajo bloqueo, aplica CAS, máquina de estados y auditoría. Una lectura vieja pierde el CAS.
- El adaptador valida que el JSON guardado diga la misma organización/equipo/asignación que la fila; que el servicio haya añadido exactamente un evento; y que la base devuelva exactamente la revisión calculada. Errores SQL → códigos del servicio sin filtrar texto; desconocidos → `*_STORE_UNAVAILABLE`.
- Debe usarse con el JWT del usuario. El módulo no importa `server-only` para poder probarse con `node:test`; el handler del servidor debe hacerlo.

**Prueba integrada real:** `tests/detroid-enterprise-supabase-store.test.mjs` corre el servicio TS real + el SQL del draft en PGlite mediante un cliente con forma de Supabase: **6/6 PASS**. Cubre crear y activar de punta a punta con auditoría, réplica idempotente sin escritura, CAS, escritura falsificada de otra empresa rechazada por el adaptador **y** por la base, JSON con tenencia incoherente rechazado, y recomendaciones de equipo de punta a punta desde una cohorte sellada.

**Hallazgo — BLOCKED (decisión de arquitectura):** con la fuga corregida, los caminos del participante (decidir, ver, entregar) no funcionan con JWT, porque el servicio necesita el agregado completo para reproducir el escenario. Hoy quedan bloqueados (fallan cerrados; el servicio lo reporta como `REVISION_CONFLICT`, mensaje confuso pero sin escritura). Opciones a decidir:
1. Patrón del repositorio de intentos (`supabase-attempt-repository.ts`): RPC privada solo para `service_role` con `p_actor` verificado en SQL. Ya es convención del repo.
2. RPC de lectura que devuelva al participante un agregado redactado y suficiente para el motor (requiere revisar qué necesita `decide`/`replay`).

**Totales:** suite Detroid **403/403 PASS**; checks SQL **24/24**; `tsc` 0 errores.

## Maestro 3 · 27 oct 2026 — participantes por vía de servidor (opción 1, decidida por Isaac)

**Decisión:** los flujos de participante (decidir, ver, entregar) usan el patrón ya existente de `detroid_attempt_store`: RPC solo para `service_role`, con `p_actor` obtenido en el servidor de `getUser()`/`workspaceUser()` y verificado en SQL. Gestión y revisión siguen con el JWT del usuario.

**SQL (draft):**
- Lógica única en funciones privadas `codezero_private.*_as(p_actor, …)` (`lab_may_actor`, `detroid_apply_team_command_as`, `detroid_submit_evaluation_as`); rechazan `p_actor` nulo.
- Dos entradas por operación: `public.detroid_*` (JWT, actor = `auth.uid()`) y `public.detroid_service_*` (solo `service_role`, actor = `p_actor`). Ningún usuario autenticado puede llamar a las versiones de servicio ni a las privadas.
- Lecturas de servidor: `detroid_service_read_team_assignment` y `detroid_service_read_evaluation` devuelven el registro solo si `p_actor` es lector/revisor del laboratorio o tiene asiento activo; si no, `null` (indistinguible de inexistente).
- La tabla cruda sigue sin ser legible por participantes con su JWT.

**TS:** `supabaseParticipantTeamJournalRepository`, `supabaseParticipantEvaluationRepository` (solo entrega; la revisión no existe en esta vía) y `supabaseParticipantAssignmentSource`. Mismas validaciones que el adaptador JWT (tenencia del JSON, un solo paso nuevo, revisión exacta).

**Pruebas reales:** checks SQL **27/27** (nuevos: lectura de servidor por asiento, bloqueo de entradas de servicio y privadas para `authenticated`, actor falsificado rechazado). Integración TS↔SQL **7/7**: cinco decisiones alternadas de dos participantes por vía de servidor hasta terminar el escenario, cierre por el admin, la vista del participante no revela compañeros, entrega por el participante, revisión por el gerente con JWT y auditoría con actor y participante correctos. Suite Detroid **404/404**, `tsc` 0 errores.

**Regla obligatoria para el handler:** el agregado o diario crudo devuelto por la vía de servicio nunca se reenvía al navegador; solo se entrega lo que producen `view`/receipts. El cliente `service_role` vive solo en el servidor (`import 'server-only'`).

**Sigue BLOCKED:** handlers Next.js que conecten esto, prueba de revocación concurrente con dos conexiones reales y revisión de un DBA antes de mover el draft a `migrations/`.

## Maestro 3 · 27 oct 2026 — ciclo editorial en SQL (punto 4 de la auditoría)

**SQL (draft):** `detroid_editorial_scenarios` (agregado), `detroid_editorial_versions` (proyección para hacer cumplir reglas) y `detroid_editorial_audit`, con RLS de lectura para `read` del laboratorio. `detroid_apply_editorial_action` (JWT) aplica bajo bloqueo:
- Permiso por acción, igual que `permissionFor`: `edit` (guardar, validar, enviar, bifurcar), `review`, `publish` (publicar, archivar).
- Máquina de estados: borrador → validado → en revisión → publicado → archivado; `request_changes` regresa a borrador.
- Separación de funciones: quien creó o editó no puede revisar. Aprobar exige revisión de privacidad. Publicar exige aprobación humana previa.
- Solo `save` cambia contenido; todas las demás acciones conservan el hash exacto. Ninguna otra versión puede alterarse de paso. Bifurcar solo desde una versión publicada o archivada.
- Versiones publicadas o archivadas inmutables por trigger; archivar es terminal; un `CHECK` de tabla impide publicar sin aprobación válida aunque falle la función.
- `detroid_service_read_published_scenario` entrega al servidor la versión publicada solo a lectores del laboratorio o miembros activos del equipo.

**Conexión con equipos:** `detroid_apply_team_command` ya no acepta crear una asignación si el escenario no está publicado en SQL con la misma organización, el mismo equipo (si aplica), la misma versión y el **mismo hash**.

**Hallazgos durante el ciclo:**
- En PL/pgSQL, la condición de un `IF` termina en el primer `THEN`, así que un `CASE WHEN … THEN` dentro la rompía: error de sintaxis, corregido.
- Lógica de `NULL`: `IF NOT (… decision='approve' …)` no rechazaba publicar si no existía decisión, porque la expresión daba `NULL`. El `CHECK` de la tabla lo detuvo; se cambió a `IS NOT TRUE` en todas las transiciones.

**TS:** `supabaseEditorialRepository`, `supabasePublishedScenarioSource` (JWT) y `supabaseParticipantPublishedScenarioSource` (servidor).

**Pruebas reales:** checks SQL **33/33**. Integración **8/8**, incluido el recorrido editorial real por SQL (guardar, validar, enviar, autoaprobación rechazada, revisión del gerente, publicación) seguido de crear, activar y decidir sobre ese mismo escenario publicado. Suite Detroid **405/405**, `tsc` 0 errores.

**Límite:** SQL valida el formato del hash, no lo recalcula. El hash canónico lo verifica TS (`integrity()` y `integrity-gate`).

## Maestro 3 · 27 oct 2026 — analítica sellada por organización (punto 8 de la auditoría)

**Hallazgo de diseño:** `learning_evidence` tiene una fila mutable por persona y actividad, y el reinicio del dueño la borra. Leer tablas vivas al generar el reporte haría que un mes "sellado" cambiara después.

**SQL (draft):** `detroid_seal_org_analytics` **materializa** los hechos una sola vez en `detroid_org_analytics_cohorts`, inmutable por trigger. Requisitos: owner/admin activo, mes UTC terminado, todos los equipos con asignaciones ese mes ya sellados; sellar dos veces falla. Los hechos incluyen asignaciones y diarios del mes, formación asignada ese mes con su estado de completado al momento del sello, y miembros (activos ∪ asientos ∪ formación del mes, para que salidas posteriores no invaliden el sello). Claves de actividad `tipo:id` se normalizan a `tipo_id` para el validador de TS.

**Acceso:** la tabla no es legible por ningún usuario. `detroid_service_sealed_org_cohort` es solo `service_role` y exige `read` de alcance organizacional (owner/admin o grant con `team_id` nulo; un grant de equipo no basta). Motivo: los hechos tienen filas por persona; con JWT, un lector podría pedirlos directamente y saltarse k=5. El handler solo puede devolver `corporateAnalyticsProjection`.

**TS:** `supabaseSealedAnalyticsSource(serviceDb, actorId)`.

**Pruebas:** checks SQL **36/36** (incluye que cambios y borrados posteriores de evidencia no alteran el sello). Integración **9/9**: sello de equipo y de organización en SQL, el servicio real de analítica reporta 50 % de participación (6 de 12), suprime el 100 % y la tendencia sin comparación, no filtra personas, asignaciones ni equipos, y niega a un revisor de equipo. Suite Detroid **406/406**, `tsc` 0 errores.

**Límites:** el denominador de miembros es el del momento del sello. El mes de cohorte de SQL usa el reloj del servidor y TS valida que el evento `create` caiga en ese mes; cerca de la medianoche UTC del cambio de mes pueden discrepar (falla cerrada, no silenciosa).

## Maestro 3 · 27 oct 2026 — índice de contratos para el maestro 4 (punto 10)

**Nuevo:** `lib/detroid/enterprise/presentation-contracts.ts` (`ENTERPRISE_PRESENTATION_CONTRACTS`). Por cada salida que el maestro 4 puede mostrar: productor, tipo, versionado, audiencia, reglas de privacidad y cómo presentar los estados que **no** deben leerse como cero, error o juicio.

**Cambio aditivo:** `CorporateAnalyticsReport` ahora lleva `contract: 'detroid.enterprise.analytics/v1'`. No se modificó ningún otro campo.

**Versionado:** con contrato, la analítica (`analytics/v1`) y las recomendaciones de equipo (`team-recommendations/v1`; v2 en integración). Sin versión, y marcados como hueco explícito: vista del equipo, contribuciones, recibo de evaluación y recibo editorial. No se les añadió campo para no alterar formas que el maestro 4 pudiera estar consumiendo; agregarlo es decisión conjunta.

**Pruebas:** `tests/detroid-enterprise-presentation-contracts.test.mjs` **4/4**. Fallan si una entrada apunta a un export inexistente, si el valor de contrato difiere del que emite el productor, si aparece una salida sin versión no declarada o si un estado suprimido no tiene instrucción de presentación. Suite Detroid **410/410**.

## Maestro 3 · 27 oct 2026 — biblioteca de empresas ficticias con versiones (punto 1 de la auditoría)

**Antes:** `synthetic-company.ts` solo validaba en memoria (sin guardar, sin versiones, sin vínculo con escenarios). El patrón automático detecta correos, URLs y teléfonos, pero no otros datos reales en texto libre.

**Nuevo:** `lib/detroid/enterprise/company-library.ts` → `companyLibraryService`, por organización:
- Ciclo: borrador → en revisión → aprobación por **otra persona** con revisión de privacidad → publicada → archivada. Cambiar una publicada exige bifurcar una versión nueva; la anterior queda intacta.
- Reutiliza `configureSyntheticCompany` (sin segundo validador), con hash de contenido canónico, idempotencia y compare-and-swap.
- Detecta contenido alterado en almacenamiento (`COMPANY_STORE_CORRUPT`).
- `resolve` entrega a un escenario solo una versión **publicada** con el hash exacto (`CompanyReference`).

**SQL (draft):** `detroid_company_library` / `_versions` / `_audit` con RLS de lectura organizacional y `detroid_apply_company_action` (bloqueo, permiso por acción, máquina de estados, separación de funciones, contenido inmutable fuera de `save`, ninguna otra versión alterada, `CHECK` de tabla para publicar). Reutiliza el trigger de inmutabilidad editorial. Todas las transiciones usan `IS NOT TRUE` (lección del ciclo editorial).

**TS:** `supabaseCompanyLibraryRepository`.

**Pruebas:** servicio **8/8** (`tests/detroid-enterprise-company-library.test.mjs`). Integración real TS↔SQL **10/10**: ciclo completo, autoaprobación rechazada, resolución por hash, un grant de equipo no basta (TS y RLS), y la base rechaza por sí sola publicar contenido alterado, que un participante archive y editar versiones publicadas. Índice del maestro 4 actualizado. Suite Detroid **419/419**, checks SQL **36/36**, `tsc` 0 errores (verificado antes del commit).

**Pendiente:** que el editor de escenarios guarde un `CompanyReference` en su contenido; hoy la biblioteca existe y resuelve, pero los escenarios aún no la citan. Cambiarlo altera el hash de los escenarios, así que conviene hacerlo como versión nueva del contenido editorial.
