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
