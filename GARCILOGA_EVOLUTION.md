# Garciloga Evolution 2026 — estado

Base auditada: `main` @ `57c5b0b97e2738c8bb03143a101702c2f55fa83a` (merge PR #336).
Destino: Zona de abordaje. No producción. Ninguna migración nueva.

## Etapa 1 · Frente 6 — Mi evolución mensual (implementado)

- Ruta: `/mi-evolucion` (`app/mi-evolucion/page.tsx`).
- Feature flag: `CODEZERO_EVOLUTION_MONTHLY=1` (además requiere el flag existente de formación por puesto). Sin flag → 404.
- Reutiliza: `readTrainingPerson` (RLS, pertenencia, alcance canónico), `competencyEvolution` (serie canónica mensual, que ya existía sin interfaz), `competencyProvenanceCopy` (nombres de competencias en 4 idiomas), `LineIcon`.
- Nuevo: `lib/evolution/monthly-evolution.ts` (proyección pura: conteos por mes, cambios de nivel del registro canónico, resumen de 12 meses, próximo reto) y `lib/localization/monthly-evolution.ts` (es/en/pt-BR/fr).
- Garantías: solo el propietario (`owner_private`), sin porcentajes ni proyecciones, sin segundo registro de competencias, sin compartir.
- Pruebas: `npm run test:evolution`.

## Etapa 2 · Frentes 3 y 9 — Mi carrera viva y clases de evidencia (implementado, parcial)

- Ruta: `/mi-carrera` (`app/mi-carrera/page.tsx`), flag `CODEZERO_EVOLUTION_CAREER=1` (+ flag de formación por puesto). `?goal=<position_key>` elige el objetivo.
- Reutiliza: `projectPositionRoutes` (Career GPS what-if), `readCompetencyCatalogPort` (catálogo publicado, valida pertenencia), `latestJobProfiles`, `careerLadder`, `isValidated`, tabla `certificates` (solo conteo, sesión del usuario).
- Nuevo:
  - `lib/evolution/career-live.ts`: separa puesto actual / objetivo profesional / ruta formativa; plan 30-60-90 que solo ordena brechas existentes (brecha con evidencia → 30, evidencia insuficiente → 60, sin evidencia → 90) con actividades del catálogo sin repetir; objetivos alternativos (hasta 3).
  - `lib/evolution/evidence-classes.ts`: contrato `simulation | learning_evidence | human_validation | formal_certification`. Solo `human_validation` (regla existente `isValidated`) es elegible para SkillProof; simulaciones se muestran como `null` → enlace a Prisma, nunca como 0.
  - `lib/localization/career-live.ts`: es/en/pt-BR/fr, incluidos los hitos de `CAREER_STEPS`.
- Navegación conectada: `/mi-evolucion` ↔ `/mi-carrera` ↔ `/pasaporte` ↔ `/competencies` ↔ Prisma.
- No incluido aún del Frente 9: enlaces compartibles con caducidad/revocación y verificación de autenticidad (requieren migración y revisión de seguridad). Títulos de puestos y actividades son contenido de catálogo en español traducido por `LocalizedContent`.

## Etapa 3 · Frente 1 — Prisma conversacional (implementado, v1 sin persistencia)

- Ruta: `/detroid/conversaciones` y `POST /api/prisma/conversation`. Flag `CODEZERO_PRISMA_CONVERSATION=1` (+ flags existentes de Prisma y derecho personal de `personalDetroidSession`).
- Sin segundo motor: `lib/prisma-conversation/model.ts` compila una conversación a un `Scenario` de `lib/detroid/engine.ts` y la juega con `replay` (DAG, métricas, efectos `later`, `minimumMetrics`, idempotencia y justificación ≥10 caracteres del motor).
- El cliente solo guarda la lista de comandos; el servidor la reproduce en cada turno y devuelve una vista sin spoilers (sin deltas, nodos futuros, señales ni retroalimentación hasta terminar).
- Memoria narrativa (líneas que recuerdan decisiones previas del intento), consecuencias inmediatas y diferidas, dificultad guiada/estándar (pistas), evaluación explicable (cada hallazgo cita las decisiones), retroalimentación por decisión y comparación de hasta 3 intentos en la sesión.
- Texto libre seguro: la justificación se acota (4000) y se muestra como texto; no se interpreta.
- Extensión de IA: `ConversationModelAdapter` + `ConversationBudget` (por defecto 0 llamadas / 0 USD) y `nullConversationAdapter`. Un adaptador futuro solo puede proponer una respuesta existente; el motor decide. Sin servicios externos.
- Contenido: `conv_renewal_at_risk` v1 (cliente + supervisor, 8 turnos, es/en/pt-BR/fr).
- Clase de evidencia: `simulation`. No crea evidencia canónica ni se persiste. Persistir intentos y comparar intentos guardados requiere migración (pendiente).
- Pruebas preexistentes que fallan también en `main` sin estos cambios (inventario de capítulos, p. ej. «24-chapter catalog…»): no relacionadas.

## Etapa 4 · Frentes 4 y 2 — Centro de impacto y simulador de talento (implementado)

- Ruta: `/impacto?organization_id=…` y `GET /api/impacto/export`. Flag `CODEZERO_EVOLUTION_IMPACT=1`.
- Autorización: `lib/evolution/impact-server.ts` usa `organizationView` (sesión del usuario, RLS) con los mismos roles que el informe mensual. Owner/admin → organización; manager/supervisor → reportes transitivos + miembros de sus equipos y equipos con `organization_team_grants.can_view`. Learners → vista de empleado (enlaces a Mi evolución / Mi carrera, sin datos agregados). El visitante nunca entra en su propio agregado. Sin cliente admin.
- Datos: solo evidencias validadas (`isValidated`) y `competencyProfile` canónico; las simulaciones de Prisma no entran. Salida solo agregada (sin nombres ni ids).
- Privacidad: `MIN_GROUP = 5`. Población menor → todo oculto (incluida la exportación, 409); puestos o meses con menos de 5 personas → ocultos.
- Vistas: cobertura por competencia, mapa de calor por puesto, evolución mensual (6 meses), comparación mes actual vs anterior, áreas que requieren apoyo con capacitación sugerida (`suggestedUnits`), exportación CSV con neutralización de fórmulas, fuente y fecha de lectura.
- Simulador (Frente 2): escenarios A/B en la URL (nunca se guardan), «¿qué pasa si capacitamos a N personas en K?», tope en personas que hoy están por debajo del nivel esperado, supuestos y limitaciones explícitos, etiquetado como proyección.
- Pendiente: visualización 3D, comparación entre equipos por nombre de equipo (hoy por puesto), planificación de capacitación con asignación, exportación del escenario.

## Etapa 5 · Frentes 5 y 8 — Scenario Studio y misiones cooperativas (implementado sobre lo existente)

Auditoría: el flujo editorial corporativo (borradores, validación, revisión con privacidad, publicación, archivo, fork, versionado, auditoría, idempotencia y RLS) y las misiones de equipo (asientos por rol ficticio, turno por nodo `nodeActors` verificado en servidor, estado compartido por `replay`, contribuciones atribuidas, entregables y evaluación) ya existían en `lib/detroid/enterprise` con migraciones aplicadas. No se reconstruyó nada ni se crearon migraciones.

- Scenario Studio: `/detroid/studio`, flag `CODEZERO_EVOLUTION_STUDIO=1` (+ `prismaManagementEnabled`).
  - `lib/evolution/scenario-studio.ts`: borrador desde la plantilla aprobada, diagnóstico localizado por escena/opción (ids, destinos, inalcanzables, ciclos, finales, datos de contacto, anclas de plantilla, consecuencias diferidas, rol inicial) que además ejecuta `validateEditorContent` del servidor, advertencia de cobertura de roles para misiones, disposición por capas, operaciones de edición puras que protegen las anclas de la plantilla, vista previa con el motor y comandos `save`/`validate`/`submit_review` exactamente aceptados por `decodeManagement`.
  - Editor visual: mapa SVG navegable por teclado, panel de escena, opciones, efectos, roles y quién decide, validación en vivo, vista previa jugable. Revisión, aprobación y publicación siguen en Gestión Prisma con sus permisos (el Studio no publica).
- Misiones cooperativas: `/detroid/misiones`, flag `CODEZERO_EVOLUTION_MISSIONS=1`.
  - `lib/evolution/cooperative-mission.ts`: resumen de colaboración por rol ficticio (decisiones, relevos, roles sin decisiones, consecuencias diferidas entre roles, totales colectivos), sin ids de usuario ni justificaciones.
  - Nuevo tipo de lectura `collaboration` en la API de gestión existente (`management-http.ts`, `management-server.ts`): requiere equipo y pasa por `team.contributions()`, que exige permiso de lectura de laboratorio.
- Pendiente: plantillas reutilizables más allá de la plantilla aprobada global, editor de consecuencias diferidas nuevas en la UI, abrir borradores guardados en el Studio, repetición controlada de misiones desde la UI.

## Etapa 6 · Frentes 7 y 10 — Nara Desarrollo Profesional y Banco de retos

### Nara Desarrollo Profesional (Frente 7)
- Auditoría: Nara 0.1 y 0.2 (soporte guiado, tickets, privacidad) viven en `feat/nara-01-support-guided-20261030` y `feat/nara-02-guided-conversation-20261030`, sin fusionar en `main`. No se modificaron ni se trajeron a esta rama (trabajo concurrente). Una fusión de prueba (`git merge-tree`) solo choca en `package.json`.
- Modo separado: `lib/nara-career/` + `/nara/desarrollo` + `POST /api/nara/desarrollo`, flag `CODEZERO_NARA_CAREER=1`. Selector de modo: Desarrollo profesional (aquí) / Soporte (`/help`, flujo de Nara Soporte).
- Enrutador determinista (sin IA externa, sin costo): progreso, siguiente paso, competencias, carrera, evidencias, escenarios, analíticas, navegación. Soporte → Nara Soporte. Permisos, pagos, suscripciones y cuenta → rechazo con enlace al perfil/soporte; nunca ejecuta acciones. Datos sensibles (contraseñas, tarjetas, CVV) → no se procesan.
- Contexto solo propio (`readTrainingPerson` con la sesión del usuario): Mi evolución, clases de evidencia, niveles. Mensajes no se guardan. Los líderes solo reciben el enlace al Centro de impacto (agregados).
- Integración pendiente para Etapa 7: añadir el modo Desarrollo dentro del asistente de Nara de la rama nara-02 una vez fusionada.

### Banco de retos (Frente 10)
- Migración `20261103110000_garciloga_evolution_challenge_bank.sql` + rollback. NO aplicada en producción.
  - Tablas `organization_challenges`, `organization_challenge_participants`, `organization_challenge_audit` con RLS; sin DML para `authenticated`.
  - Funciones (solo `service_role`, actor verificado): guardar con revisión optimista, abrir/cerrar, invitar (managers/supervisores solo a personas de su grafo `organization_access`; cupo), responder (solo la persona invitada).
  - Cada reto envuelve una actividad publicada de tipo entregable/proyecto/capstone con competencias de esa actividad. La entrega, la revisión humana y la evidencia usan el flujo existente de la Academia, así que SkillProof solo recibe evidencia validada. La migración no escribe evidencia.
- QA real en PostgreSQL 16 desechable: `CHALLENGE_BANK_DISPOSABLE_CONFIRM=1 CHALLENGE_BANK_LOCAL_PG_URL=… npm run test:evolution:db` → 30/30 PASS (incluye RLS por organización y rol, grafo de acceso, cupo, transiciones, permisos de funciones y rollback). Encontró y corrigió un hueco: reducir el cupo por debajo de los inscritos.
- `/retos` (flag `CODEZERO_EVOLUTION_CHALLENGES=1`) y `POST /api/retos`: retos abiertos, mis invitaciones (aceptar/rechazar/retirarme, abrir el entregable), gestión para líderes (crear, abrir, cerrar, invitar, resumen por estado). Lecturas con la sesión del usuario (RLS). Texto explícito: no es una bolsa de empleo.
- Conectado con Academia (entregable), Mi carrera y Nara.
- Pendiente: reconocimientos al completar, seguimiento de entregas por reto en la vista de gestión.

## Etapa 7 · Integración final (rama candidata)

- Rama candidata: `ccr-c4266de2-86tb63` (la sesión solo puede escribir aquí). Integra `main` @ `1957731` (PR #339) sin conflictos.
- `feat/garciloga-evolution-master` ya existe en el remoto con historia NO relacionada con `main` (sin base común, 2387 commits del 29/10, otra iniciativa). No se modificó ni se usó.
- Nara 0.2 (`feat/nara-02-guided-conversation-20261030`): `git merge-tree` contra esta rama → único conflicto en `package.json` (scripts). Resolución esperada: conservar ambos conjuntos de scripts. Después, unir el modo Desarrollo al asistente de Nara.
- No hay merge a `main`, despliegue, migraciones productivas ni activación de flags.

### Evidencia de verificación (rama integrada)

| Verificación | Resultado |
|---|---|
| `npm run test:evolution` | PASS (74/74) |
| `npm test` completo | 3892/3934 pass, 38 fail; `main` @ 1957731: 3839/3881 pass, mismas 38 fallas (inventario de capítulos, etc.). Fallas solo en esta rama: 0 |
| `npm run prebuild` (cadena previa a Vercel) | PASS |
| `tsc --noEmit` | PASS |
| `next build` | PASS (todas las rutas nuevas como `ƒ`) |
| `npm run test:evolution:db` (PostgreSQL 16 local desechable) | PASS (30/30) |
| Migración en Supabase QA (`garciloga-qa`, `lfbviwinvgcydgcpfezp`, 2026-10-30) | PASS: aplicada; 15/15 comprobaciones en el esquema real dentro de una transacción revertida (sin datos residuales): creación solo por líderes de la propia organización, competencias validadas, borradores ocultos a colaboradores, invitaciones solo a miembros, solo la persona invitada responde, RLS de lectura entre organizaciones, `authenticated` sin ejecución de RPC ni escritura directa. Asesor de seguridad: solo INFO esperado (auditoría sin políticas, uso exclusivo del servidor). Producción (`codezero`) NO modificada |
| E2E / visual / responsive en navegador | BLOCKED: requiere sesión autenticada con flags y datos sembrados |
| Bocetos PC/Android claro/oscuro | PASS parcial: 20 capturas reales de producción en `docs/garciloga-evolution-bocetos/` (Studio, conversación, Nara, verificación y evolución pública); las páginas con sesión requieren E2E autenticada (excluida) |

### Feature flags (todas apagadas por defecto)

| Flag | Habilita | Requiere además |
|---|---|---|
| `CODEZERO_EVOLUTION_MONTHLY` | `/mi-evolucion` | formación por puesto |
| `CODEZERO_EVOLUTION_CAREER` | `/mi-carrera` | formación por puesto |
| `CODEZERO_PRISMA_CONVERSATION` | `/detroid/conversaciones`, `/api/prisma/conversation` | flags Prisma + derecho personal |
| `CODEZERO_EVOLUTION_IMPACT` | `/impacto`, `/api/impacto/export` | workspace |
| `CODEZERO_EVOLUTION_STUDIO` | `/detroid/studio` | `prismaManagementEnabled` |
| `CODEZERO_EVOLUTION_MISSIONS` | `/detroid/misiones`, lectura `collaboration` | `prismaManagementEnabled` |
| `CODEZERO_NARA_CAREER` | `/nara/desarrollo`, `/api/nara/desarrollo` | formación por puesto |
| `CODEZERO_EVOLUTION_CHALLENGES` | `/retos`, `/api/retos` | migración 20261103110000 aplicada |
| `CODEZERO_PRISMA_CONVERSATION_SAVE` | intentos guardados | migración 20261103130000 |
| `CODEZERO_EVOLUTION_SHARE` | compartir evolución, `/evolucion/[token]` | migración 20261103130000 |
| `CODEZERO_EVOLUTION_ORG_TEMPLATES` | plantillas por empresa en el Studio | migración 20261103140000 |
| `CODEZERO_SKILLPROOF_LINKS` | `/skillproof`, `/api/skillproof`, `/verificar/[token]` | migración 20261103120000 aplicada |

### Migraciones
- `supabase/migrations/20261103110000_garciloga_evolution_challenge_bank.sql` + `supabase/rollbacks/…down.sql`. Aplicada en Supabase QA; no aplicada en producción.
- `supabase/migrations/20261103120000_garciloga_evolution_skillproof.sql` + rollback. Aplicada en Supabase QA; no aplicada en producción.

### Reutilizado vs nuevo
- Reutilizado: motor Detroid (`engine.ts`), `competencyEvolution`, `competencyProfile`, `isValidated`, `readTrainingPerson`, `projectPositionRoutes`, catálogo de competencias, `organizationView`, flujo editorial y simulación de equipo corporativos, API de gestión, flujo de prácticas/revisión/evidencia, `LineIcon`, localización existente.
- Nuevo: proyecciones `lib/evolution/*`, `lib/prisma-conversation/*`, `lib/nara-career/*`, 8 páginas, 5 rutas API, lectura `collaboration`, tablas/funciones del Banco de retos, textos en 4 idiomas.

### Riesgos de seguridad y compatibilidad
1. RLS de retos validada en Supabase QA; las lecturas agregadas de `/impacto` usan RLS existente pero no se probaron con datos de QA (no hay suficientes miembros: mínimo 5). QA no tiene managers/supervisores, así que la invitación por grafo de acceso solo se probó en PostgreSQL local.
8. Supabase QA reporta 10 funciones `SECURITY DEFINER` ejecutables por `authenticated` (preexistentes, ajenas a esta iniciativa).
2. `/api/retos` usa el cliente de servicio solo para las RPC; las funciones revalidan actor, rol y grafo. Revisar en la auditoría de funciones privilegiadas.
3. La lectura `collaboration` añade un tipo al decodificador de gestión; probada, pero cambia un contrato compartido con Prisma Gestión.
4. `MIN_GROUP=5` fijo: confirmar política de privacidad con negocio.
5. Nara 0.2 ya está fusionada en esta rama: su PR propio quedará redundante al fusionar #341.
6. Títulos de puestos/actividades del catálogo dependen de la traducción de `LocalizedContent`.
7. `feat/garciloga-evolution-master` remota sin historia común: no fusionar; archivada con tag y PR #293 cerrado como reemplazado.
9. `/verificar` y `/evolucion` son públicas: muestran el nombre solo si el titular lo elige; `/verificar` muestra la organización.

## Rescate de PR #293 y SkillProof verificable (Frente 9 completo)

- Portado sin cambios de lógica desde `feat/garciloga-evolution-master` @ 173dc4fd (PR #293): `lib/evolution/skillproof/{shared,skillproof,skillproof-review,learning-impact}.ts` y `tests/garciloga-evolution-skillproof-review.test.mjs` (8/8). Lo demás de #293 se descartó: Career GPS duplicado con `/mi-carrera`; importación masiva fuera de alcance (ya existe `team-import`); catálogos con complemento de vacantes.
- Migración `20261103120000_garciloga_evolution_skillproof.sql` + rollback: `skillproof_proofs`, `skillproof_events`, `skillproof_links` con RLS (prueba: titular y grafo de acceso; enlaces: solo titular), funciones solo `service_role`. Reglas en SQL: ≥2 evidencias validadas (misma regla que `isValidated`) de ≥2 casos independientes, revisadas por otra persona; aprobador independiente (no el titular ni quien revisó alguna evidencia fijada; owner/admin o grafo de acceso); revisión optimista; motivos de una lista cerrada; una prueba activa por competencia; revocar la prueba revoca sus enlaces; enlaces de 1 a 90 días, máximo 5 activos, guardados solo como SHA-256 de un token de 256 bits.
- `/skillproof` (flag `CODEZERO_SKILLPROOF_LINKS=1`): competencias elegibles, mis SkillProof, enlaces (crear 7/30/90 días, revocar), revisiones pendientes del equipo. El token nuevo se muestra una sola vez desde el fragmento de la URL.
- `/verificar/[token]` (pública, noindex, sin referrer, con límite de solicitudes): estado vigente, revocado, caducado o no encontrado; competencia, titular, organización, fechas y número de evidencias. Sin ids ni contenido. Distinta de `/verify` (certificados formales).
- Centro de impacto: «antes y después» con `aggregateLearningImpact` de #293 (puntaje validado 90–180 días atrás frente a los últimos 90 días, mismas personas, k=5; puntos, no ROI).
- QA: `npm run test:evolution:db` → 41/41 SkillProof en PostgreSQL local. Supabase QA (`garciloga-qa`): aplicada; 21 comprobaciones del flujo completo en transacciones revertidas, sin datos residuales. Un resultado inicial «valid tras revocar» resultó ser un artefacto de la prueba (función `STABLE` y revocación en la misma sentencia); en sentencias separadas da «revoked».

## Cierre de pendientes (sin E2E; Nara queda pendiente por decisión del propietario)

Migración `20261103130000_garciloga_evolution_followups.sql` + rollback (aplicada en Supabase QA; no en producción). QA local `scripts/evolution-followups-db-check.mjs` 33/33; QA en Supabase con usuarios reales y transacción revertida: todo según lo esperado, sin datos residuales.

- F1 · Intentos guardados (`CODEZERO_PRISMA_CONVERSATION_SAVE=1`): tabla `prisma_conversation_attempts` solo del jugador (ni líderes ni admins la leen), guardado de solo-agregar (no se reescriben decisiones), intentos terminados inmutables, máximo 100. `/api/prisma/conversation/attempts` reproduce con el motor y guarda solo resultados derivados en servidor. UI: guardar, continuar, eliminar y comparar hasta 3 intentos guardados.
- F6 · Compartir mi evolución (`CODEZERO_EVOLUTION_SHARE=1`): opcional, resumen de conteos calculado en servidor (sin organización, evidencias ni justificaciones), nombre solo si se elige, enlaces de 7/30/90 días revocables guardados como SHA-256. Página pública `/evolucion/[token]`.
- F9 · `/verificar`: el titular decide si se muestra su nombre (por defecto no). Resuelve el riesgo abierto 9.
- F10 · Reconocimientos de lista cerrada (completado, entregable de calidad, colaboración, iniciativa) por un líder independiente a participantes que aceptaron; seguimiento de entregas (sin entrega / entregado / revisado por una persona) desde el flujo de prácticas existente, con RLS.
- F5 · Studio: abrir borradores guardados (versión) y añadir/quitar consecuencias diferidas en opciones nuevas, solo hacia escenas posteriores (misma regla que el servidor).
- F2 · Mapa de calor por puesto o por equipo (una persona puede estar en varios equipos; grupos de menos de 5 ocultos) y exportación CSV del escenario simulado, marcada como proyección.
- F3 · Mi carrera muestra los objetivos acordados del plan de desarrollo existente con su avance canónico, vencidos y actividad sugerida.
- F8 · Repetición controlada: enlace a Gestión Prisma para crear una nueva asignación del mismo escenario publicado (el historial se conserva).
- No se hizo: visualización 3D (no aporta sobre el mapa de calor 2D accesible; el encargo la pedía «cuando aporte valor»), E2E (excluidas por el propietario) e integración con Nara 0.2 (pendiente por decisión del propietario).

## Activación en vista previa y siguientes frentes

- Vista previa de Vercel de la rama `ccr-c4266de2-86tb63` (proyecto `codezero`, variables por rama): Supabase QA (`lfbviwinvgcydgcpfezp`), modo sandbox, flags de Prisma necesarios y los 12 flags de Evolution en `1`. Falta `SUPABASE_SECRET_KEY` de QA (cifrada; no se copió): sin ella las rutas que usan el cliente de servicio (retos, SkillProof, guardado de intentos, compartir, Nara, plantillas) responderán error en la vista previa. Producción no se modificó.
- Nara 0.2 integrada: fusión de `feat/nara-02-guided-conversation-20261030` (conflicto solo en `package.json`: `prebuild` actual + `npm run test:nara`); `test:nara` 127/127. El asistente de soporte muestra un selector Soporte / Desarrollo profesional que solo enlaza al modo separado.
- Prisma: dos conversaciones nuevas (`conv_peer_handoff`, `conv_executive_pitch`) en 4 idiomas con memoria, consecuencias diferidas y evaluación; prueba que recorre todas las rutas de todas las conversaciones.
- Plantillas por empresa (`CODEZERO_EVOLUTION_ORG_TEMPLATES=1`): migración `20261103140000` + rollback. Quien puede publicar convierte una versión propia publicada y con revisión de privacidad (solo escenarios de toda la organización) en plantilla; lectura con RLS para quienes editan en esa empresa; retiro. El registro del servidor las sirve y el editor sigue rechazando plantillas de otra organización. QA local 17/17; Supabase QA: permisos verificados (QA no tiene versiones publicadas para promover).

## Pendientes
- Global: E2E autenticado (excluido por el propietario) y capturas de las páginas con sesión.
