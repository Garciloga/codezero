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
