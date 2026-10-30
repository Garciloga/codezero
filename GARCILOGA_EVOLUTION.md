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
- Migración `20261102090000_garciloga_evolution_challenge_bank.sql` + rollback. NO aplicada en producción.
  - Tablas `organization_challenges`, `organization_challenge_participants`, `organization_challenge_audit` con RLS; sin DML para `authenticated`.
  - Funciones (solo `service_role`, actor verificado): guardar con revisión optimista, abrir/cerrar, invitar (managers/supervisores solo a personas de su grafo `organization_access`; cupo), responder (solo la persona invitada).
  - Cada reto envuelve una actividad publicada de tipo entregable/proyecto/capstone con competencias de esa actividad. La entrega, la revisión humana y la evidencia usan el flujo existente de la Academia, así que SkillProof solo recibe evidencia validada. La migración no escribe evidencia.
- QA real en PostgreSQL 16 desechable: `CHALLENGE_BANK_DISPOSABLE_CONFIRM=1 CHALLENGE_BANK_LOCAL_PG_URL=… npm run test:evolution:db` → 30/30 PASS (incluye RLS por organización y rol, grafo de acceso, cupo, transiciones, permisos de funciones y rollback). Encontró y corrigió un hueco: reducir el cupo por debajo de los inscritos.
- `/retos` (flag `CODEZERO_EVOLUTION_CHALLENGES=1`) y `POST /api/retos`: retos abiertos, mis invitaciones (aceptar/rechazar/retirarme, abrir el entregable), gestión para líderes (crear, abrir, cerrar, invitar, resumen por estado). Lecturas con la sesión del usuario (RLS). Texto explícito: no es una bolsa de empleo.
- Conectado con Academia (entregable), Mi carrera y Nara.
- Pendiente: reconocimientos al completar, seguimiento de entregas por reto en la vista de gestión.

## Pendiente (partes de 1, 2, 3, 5, 6, 7, 8 y 9; Etapa 7 de integración)

No implementados en esta entrega. El motor causal de Prisma (`lib/detroid`, `lib/prisma-evolution`), Talent Map (`lib/organization-command*`), pasaporte (`lib/professional-passport.ts`, `lib/detroid/passport-projection.ts`) y evidencias validadas (`lib/validated-evidence*.ts`) son los puntos de extensión a reutilizar.
Bocetos PC/Android: pendientes. Compartir logros (Frente 6): pendiente, requiere control explícito de privacidad.
