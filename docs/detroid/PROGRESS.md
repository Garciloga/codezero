# Detroid · avance de implementación

**Corte vigente · 26 octubre 2026: estimación global de desarrollo 16%.** Los porcentajes inferiores corresponden a cortes históricos. Es una aproximación de alcance D1–D14, no una medición de pruebas ni disponibilidad. Ningún D completo: hay componentes implementados de D1/D2/D3/D4/D7/D8/D11 y la mayoría de integraciones siguen pendientes. No se calcula por archivos o líneas. La confianza de esta estimación es limitada mientras los lotes no se descompongan en un denominador de entregables acordado.

| Bloque entregado | Estimación al cierre | Alcance y evidencia |
| --- | --- | --- |
| 3 · Recorrido y análisis | 7% | Proyección sin nodos futuros, consecuencias observadas con causa, debrief y exploración posterior separada; servicio vuelve a comprobar permisos. 28 pruebas Node al cierre. |
| 4 · Visor reutilizable | 8% | Zoom, desplazamiento contenido, selección, regreso al punto actual, enlace causal y alternativa textual. 32 pruebas incluyendo SSR; después, 73 comprobaciones Chromium en cinco anchos y dos temas. No conectado a una página de producto. |
| 5 · Persistencia personal candidata | 10% | Adaptador Supabase y RPC privada, INSERT único/CAS, historial sin reescritura, control de perfil activo y aislamiento. Cinco pruebas PostgreSQL PGlite, incluida reapertura desde disco. SQL DRAFT, no instalado remotamente. |
| 6 · API personal sandbox | 12% | Crear, guardar, reanudar, renombrar, recorrido, historial, análisis y exploración. Sesión existente, origen, límites, validación estricta y respuestas sin caché. Suite final 41/41 con recorrido HTTP → servicio → PostgreSQL bajo sesión simulada. |
| 7 · Página y formulario | 14% | /detroid conecta creación, decisiones, justificación, ayuda, confianza declarada, recorrido y renombrado con la API. Reanudación por enlace, carga autorizada en servidor, privacidad/no-store y entrada desde decisiones personales. Sin instalación remota. |
| 8 · Continuidad, idiomas y accesibilidad | 16% | Confirmación tras readback, reintento idéntico ante respuesta perdida, conflictos entre pestañas sin sobrescribir historial, borrador retenido y retirada de datos al perder acceso. Interfaz/escenas ES/EN/PT/FR; narrativa futura solo en servidor. 48/48 pruebas Detroid, 14/14 regresiones y 152 comprobaciones Chromium contra handlers/servicio/PGlite con identidad simulada. |

TypeScript completo PASS tras corregir seis diagnósticos anteriores de estrechamiento en engine.ts. Next compila con Turbopack pero el build completo FAIL al capturar la salida de TypeScript --showConfig; no se deshabilitaron verificaciones. Detalle de comandos, límites, script visual y siguientes gates en [VALIDATION-20261026.md](./VALIDATION-20261026.md).

**Pendientes principales:** migración definitiva tras reconciliación/advisors, instalación QA dedicada, autenticación HTTP real y transacciones concurrentes en conexiones independientes; permisos corporativos/líder/configuración; interfaz de exploración alternativa y sala de análisis extendida; persistencia/versionado de escenarios y registro auditable de renombrados; estado entre capítulos y los 23 capítulos restantes; competencias canónicas/mapas/revisión; avisos, portafolio, colaboración/editor, integración transversal, widgets y Android. No confundir la reapertura de PGlite o dos pestañas de QA con sincronización multidispositivo real ni el visor de ruta con el árbol completo/minimapa. No hay cambios productivos ni disponibilidad nueva para usuarios.

## Bloque de arranque · motor y contratos de avance
Código implementado: motor determinista de decisiones con replay, validación de escenarios, consecuencias diferidas con causa, idempotencia, proyección del nodo actual sin revelar ramas futuras y validación del nombre de empresa simulada. Incluye primer capítulo ejecutable por el motor y estructura editorial de ocho etapas/24 capítulos; los otros 23 capítulos no son jugables todavía.

Contratos de avance de campaña, exploración y plan separados. Señales preliminares basadas en casos revisados distintos; no sustituyen competency-matrix ni niveles validados. No incluye recomendaciones de promoción o aptitud laboral.

Validación local: Node v24.22.1, comando node --test tests/detroid-engine.test.mjs tests/detroid-progress.test.mjs: 13/13 pruebas aprobadas. Se recorren todas las rutas del primer capítulo. No se ha ejecutado typecheck/build del repositorio completo ni QA con base de datos o navegador.

Estado D1 parcial, D2 parcial, D4 parcial; D3 y D5–D14 pendientes. Ningún bloque D completo. Estimación inicial de desarrollo global: **3%**, aproximación de alcance, no certificación ni porcentaje de pruebas. Se actualizará al completar entregables verificables; no se calcula por cantidad de archivos o líneas.

Pendiente inmediato: repositorio local completo para compilación, persistencia transaccional y autorización del servidor; después interfaz de árbol y continuidad web/app. Las funciones puras no son un límite de seguridad: el adaptador de servidor debe comprobar contexto y permisos, cargar la versión de escenario confiable y persistir comandos con restricciones transaccionales.

No se ha desplegado ni modificado la experiencia de producción. La aprobación de contenido/QA por el propietario permite implementar; no representa pruebas técnicas ejecutadas.

## Bloque 2 · servicio de intentos y concurrencia
Implementado attempt-service.ts: crear intento con versión confiable de escenario, reanudar por replay, guardar comandos mediante contrato de actualización atómica por revisión, reintentos idempotentes, cambiar nombre sin reiniciar y leer solo eventos recorridos. Proyecta opciones actuales sin publicar consecuencias futuras.

Permisos delegados a un proveedor de acceso vivo, obligatorio por operación: actor activo, lectura, decisión y configuración separadas. La prueba demuestra lectura de líder sin decisión/configuración y revocación. El proveedor real de membresías/RLS aún debe implementarse; estas pruebas no certifican autorización de producción.

Persistencia: contrato AttemptRepository con INSERT IF ABSENT y compareAndSwap; probado con repositorio en memoria de aislamiento por clonación y concurrencia. NO es persistencia durable, no hay tablas nuevas ni conexión Supabase. El adaptador debe implementar atomicidad real, versiones inmutables y revalidación de alcance en la transacción. No usar un repositorio en memoria en producción.

Verificación: node --test tests/detroid-*.test.mjs, **19/19 PASS** (13 anteriores y seis nuevas). Incluye reanudación desde nueva instancia de servicio sobre el mismo repositorio, carrera entre dos decisiones, idempotencia, revocación, acceso cruzado y renombrado. No se ejecutó build/typecheck completo, SQL ni navegador. Instalación de dependencia para pruebas PostgreSQL local bloqueada por HTTP 403 del registro npm.

**Estimación global actual: 5% (+2 puntos frente a 3%)**. D2 avanzó parcialmente; ningún bloque D1–D14 completo. El 3% anterior es histórico. Pendiente: adaptadores de persistencia/identidad, transacciones y pruebas reales SQL, endpoints y árbol visual. Sin despliegue.

## B3 · Academia adaptativa (E2) · contrato del recomendador · 26 octubre 2026
**Estado: PARCIAL — Desarrollado y probado como contrato puro; NO integrado a superficies ni servidor.**

Implementado `lib/adaptive-academy.ts` sobre las fuentes existentes (sin tablas nuevas ni motor paralelo): lee `competencyProfile` (niveles canónicos de `competency-matrix`), señales Detroid de `progress.competencySignals` y metas de planes (`development-plan`). Política determinista y explicable: acción de plan aceptada → error crítico → evidencia insuficiente → brecha observada con evidencia revisada → práctica Detroid → metas de organización/personales → refuerzo (>180 días) → transferencia a caso nuevo. Máximo 3 propuestas, una por competencia y por actividad, cada una con `reasonCodes`, actividad, `evidenceRefs`, objetivo, criterio de cierre, incertidumbre y `requiresReview`. ID estable por hash (recomputación idempotente). `state:'proposed'`: nunca asigna, acredita ni etiqueta desempeño.

Elegibilidad (`eligibleActivities`): solo `published` + `entitled` + `authorized` + idioma disponible + ruta interna; borradores, bloqueadas por plan, no autorizadas, sin traducción o enlaces externos se descartan. Sin actividad elegible no hay propuesta (no hay enlaces rotos). Descartes/posposiciones respetados; cursos completados no se repiten.

Ciclo Detroid → recomendación → reevaluación: `closureStatus` cierra solo con evidencia **revisada**, posterior a la propuesta, en un **caso distinto** a los ya contados y al nivel objetivo; distingue `open`, `review_pending`, `reinforce` y `closed`. Leer un curso nunca cierra una recomendación.

Vínculos editoriales: `DETROID_ACTIVITY_LINKS` registra solo el capítulo jugable (`account-in-risk` v1). Los cursos publicados no declaran competencias hoy: sus vínculos requieren revisión editorial antes de existir (bloqueo editorial, no técnico).

QA: `node --test tests/adaptive-academy.test.mjs` **8/8 PASS**; Detroid + B3 56/56 PASS; `tsc --noEmit` PASS; `npm test` 1793 PASS / 4 FAIL — los mismos 4 fallan sin este cambio (isotipo, menú compacto, traducciones, CTA Android), no atribuibles a B3. NOT RUN: build Next, SQL/RLS, E2E, navegador, Android.

Pendiente B3: adaptador servidor (catálogo publicado + entitlements + asignaciones + sesión), persistencia de aceptación/descarte con auditoría, UI en /inicio, /learn y /detroid con "por qué" e ignorar/posponer, textos ES/EN/PT/FR de `reasonCodes`, vínculos curso→competencia revisados, adaptador B2 que escriba evidencia Detroid revisada con `independent_key = caseId`.

**Estimación global: se mantiene en 16%.** Contrato probado sin integración funcional de usuario; no se suma avance hasta conectar servidor y superficie.

### B3 · conexión a servidor y /inicio · 26 octubre 2026
**Estado: PARCIAL — Integrado detrás de bandera OFF (`GARCILOGA_ADAPTIVE_ACADEMY=1`); no activado ni desplegado.**

- `lib/adaptive-academy-server.ts` (`server-only`): solo contexto propio. Catálogo = `listPublishedCourses` (publicado, no archivado, revalidado). Vínculo curso→competencia = asignaciones vivas (`organization_course_assignments`, sin `revoked_at`) de la organización activa; planes `learning_development_plans` aceptados; lecturas `course_lesson_reads`. Todo con cliente de sesión (RLS existente). Detroid solo si `detroidEnabled()`. Si alguna fuente falla: estado `unavailable` y nada se propone (evita prioridades equivocadas). Evidencia = el mismo conjunto revisado que ya usa el resumen de competencias de /inicio (una sola fuente).
- `assembleSources` (puro, probado): descarta otras organizaciones, asignaciones revocadas, cursos no publicados y claves de competencia inválidas; la actividad de un plan solo se usa si coincide con una actividad viva.
- /inicio (alumno): widget "Siguientes pasos recomendados" en el panel de widgets existente, con motivo, objetivo, criterio de cierre, revisión humana e incertidumbre; aviso explícito de que no son asignaciones ni calificaciones. Si el análisis falla no bloquea el resto. Textos registrados en EN/PT/FR.
- Límites conocidos: contenido de curso sin campo de idioma → cursos solo elegibles en `es`; sin personas en contexto personal no hay vínculos de curso (solo Detroid); descartar/posponer no se persiste aún (no hay tabla); evidencia Detroid revisada depende de B2 y de instalar el almacén DRAFT.

QA: tests/adaptive-academy 10/10 PASS; `tsc --noEmit` PASS; `npm test` 1795 PASS / 4 FAIL, los mismos 4 que fallan en la base (las cadenas sin traducir que restan son preexistentes de Detroid/campaña). NOT RUN: build Next, consultas reales bajo RLS en Supabase QA, E2E autenticado, navegador/responsive, Android.

**Estimación global: se mantiene en 16%** hasta verificar el recorrido autenticado contra una base QA.

### B3 · tabla de descartes/posposiciones · 26 octubre 2026
**Estado: Desarrollado y probado en PostgreSQL desechable (PGlite). SQL DRAFT — NO aplicado en Supabase QA ni producción.**

- `supabase/local_qa_drafts/learning_recommendation_feedback.DRAFT.sql`: `public.learning_recommendation_feedback`, solo inserción (sin UPDATE/DELETE), estado actual = último evento por actividad|competencia. RLS: la persona solo lee/escribe sus filas; filas de organización solo con membresía activa (al perderla dejan de verse, sin borrarse). `until` obligatorio para posponer, futuro y ≤ 90 días; `created_at` no falsificable; `unique(user_id,request_id)` absorbe reintentos. Reversión: `drop table`, sin dependencias.
- `POST /api/learning-recommendations` (bandera B3 obligatoria, origen confiable, sin sesión de soporte, límite 30/10 min, formulario acotado y estricto, posponer fijo a 7 días en servidor). Escribe con cliente de sesión: RLS decide identidad y organización.
- Adaptador: lee eventos del contexto activo; si la tabla no existe todavía, las propuestas siguen y los botones se ocultan. Widget /inicio: "Ignorar" y "Posponer 7 días" con `request_id` fijo por render. Textos EN/PT/FR registrados.
- Pendiente: interfaz para ver/restaurar descartados (la API ya acepta `restored`); instalación en QA tras revisar advisors; E2E autenticado.

QA: PGlite 3/3 PASS (propias/idempotencia, suplantación, organización ajena o inactiva, fechas y valores inválidos, inmutabilidad, aislamiento); adaptive-academy 12/12 PASS; `tsc` PASS; `npm test` 1800 PASS / 4 FAIL preexistentes. NOT RUN: Supabase QA, advisors, E2E, navegador, build.

**Estimación global: se mantiene en 16%.**

### B3 · restaurar sugerencias ocultas · 26 octubre 2026
`hiddenView` (puro) lista hasta 10 sugerencias ignoradas/pospuestas vigentes cuya actividad sigue publicada y autorizada; el widget de /inicio las muestra en "Sugerencias ocultas" con "Volver a mostrar" (evento `restored`, mismo endpoint, mismo `request_id` por render). Sin la tabla instalada no aparece. QA: adaptive-academy 13/13 PASS, `tsc` PASS, `npm test` 1801 PASS / 4 FAIL preexistentes. NOT RUN: navegador, E2E, Supabase QA. Estimación global: 16% sin cambio.

## B2 · Detroid → evidencia revisada → recomendación → reevaluación · 26 octubre 2026
**Estado: PARCIAL — contratos puros desarrollados y probados de extremo a extremo; sin persistencia, sin UI de revisión, sin instalación.**

- `lib/detroid/evidence.ts`: rúbricas versionadas por escenario (`detroid-account-in-risk-r1`, `detroid-renewal-scope-r1`) con observaciones por decisión (apoya/preocupa + código) que orientan al revisor y **no son puntajes**. `evidenceCandidate`: solo de un intento terminado, versión y rúbrica conocidas; reproduce el motor en servidor, conserva justificaciones, confianza y ayuda; estado `pending_human_review`, sin nivel. `reviewedEvidence`: prohíbe autorrevisión, limita puntajes a las competencias de la rúbrica (0–4, máx. 3), exige retroalimentación ≥40 caracteres y errores críticos de la lista existente; produce el formato canónico `CompetencyEvidence` con `independent_key = caseId` (repetir el caso no suma independencia) y fecha de observación del intento. Correcciones: la última revisión por candidato prevalece, el historial se conserva.
- `RENEWAL_CASE` (`renewal-scope` v1): segundo caso CS→AM con información incompleta, decisiones ramificadas y consecuencia diferida, usado para reevaluar en un caso **distinto**. Motor listo; aún no se puede iniciar desde /detroid, por eso no se recomienda en /inicio (sin enlaces rotos).
- Prueba integral: recorrido del capítulo 1 → candidato → revisión nivel 2 en planeación → perfil canónico nivel 2 (<3 esperado) → B3 propone `renewal-scope` (nunca el caso ya contado) → recorrido del caso 2 → revisión nivel 3 → recomendación `closed` → perfil sube a nivel 3 con 4 evidencias.

**Bloqueo de esquema (decisión necesaria):** `learning_evidence_history` exige `submission_id` → `learning_practice_submissions`. Opciones: (a) registrar cada envío Detroid como `learning_practice_submissions` con actividad de catálogo `detroid:*` y reutilizar la RPC de revisión existente; (b) tabla puente de revisiones Detroid unida en lectura. Recomendación técnica: (a), reutiliza revisión, RLS y lectores actuales sin lector paralelo; requiere reconciliar `learning_activity_catalog` y validar con advisors en QA.

Pendiente B2: persistencia según la decisión anterior, cola/pantalla de revisión para líder autorizado, `renewal-scope` jugable en /detroid (selector de caso y resolver de servidor), textos ES/EN/PT/FR del caso 2, entregable escrito de cierre.

QA: detroid-evidence 4/4 PASS; `tsc` PASS; `npm test` 1805 PASS / 4 FAIL preexistentes. NOT RUN: SQL, Supabase QA, navegador, E2E, Android.

**Estimación global: 16% → 17% (+1).** Justificación: entregables B2 verificados por prueba —evidencia provisional desde decisiones, revisión humana con reglas, segundo caso ejecutable por el motor y ciclo de reevaluación cerrado en código—; se cuenta solo un punto porque nada es aún usable por personas (sin persistencia ni UI de revisión).

### B2 · opción (a) y `renewal-scope` jugable · 26 octubre 2026
**Decisión del propietario: opción (a).** Un intento Detroid terminado se registra como `learning_practice_submissions` de una actividad `detroid:*` de `learning_activity_catalog`; la **RPC existente `review_training_practice`** (sin cambios) produce la fila canónica de `learning_evidence_history`. Sin almacén ni lector paralelo.

- `supabase/local_qa_drafts/detroid_review_submissions.DRAFT.sql`: dos actividades de catálogo (`content_key = caseId`, `version = rubricVersion`, `deliverable`, 3 competencias) y RPC `submit_detroid_review` (solo service_role). Verifica perfil activo, dueño del intento, contexto personal (corporativo cerrado hasta tener política), revisión exacta del intento y número de decisiones, actividad/rúbrica activas. Una entrega por candidato (índice único + bloqueo), reintento idempotente, conflicto si cambia el texto. **No** escribe filas `self`/`auto`: Detroid no tiene autoevaluación y las decisiones no son evidencia antes de la revisión humana. `answers` sigue siendo arreglo JSON para no romper lectores actuales. Reversión documentada.
- Regla alineada: la revisión debe calificar **todas** las competencias de la rúbrica (igual que `training_valid_scores`); el contrato puro se ajustó a la regla SQL, no al revés.
- Servidor: `requestReview` autoriza con el servicio, reconstruye el candidato desde los comandos guardados (nunca del cliente) y llama la RPC. `/api/detroid` acción `request_review` (`id`, `revision` exactos). Reproductor: botón "Enviar a revisión" al terminar y aviso de que no cuenta como evidencia validada hasta la revisión. ES/EN/PT/FR.
- `renewal-scope` jugable: registro `PLAYABLE_CASES` en servidor (el cliente solo envía el id; la versión la decide el servidor), selector de caso, escenas y opciones EN/PT/FR solo en servidor, encabezado con el nombre del caso. B3 ya puede recomendar ambos casos.

QA: `scripts/detroid-evidence-db-check.mjs` **4/4 PASS** contra las RPC reales de role-training (sandbox migrations) + DRAFT de intentos + DRAFT nuevo en PGlite: entrega única sin evidencia propia, rechazo de terceros/revisión obsoleta/contexto corporativo/rúbrica desconocida/texto corto o cambiado, autorrevisión y gerente sin alcance denegados en contexto personal, fila canónica con `independent_key = caseId` idéntica en forma al contrato puro, reevaluación en otro caso sube el nivel canónico a 3. detroid-evidence 7/7 PASS; navegador Detroid 152/152 PASS (Chromium, 4 idiomas, PGlite, identidad simulada); `tsc` PASS; `npm test` 1808 PASS / 4 FAIL preexistentes. NOT RUN: Supabase QA/advisors, sesión real, pantalla de revisión con un intento Detroid real, build, Android.

Pendiente B2: instalar ambos DRAFT en QA y comprobar la cola de revisión existente con una entrega Detroid; política corporativa (líder revisa intentos de su equipo); entregable escrito de cierre como campo propio; prueba de navegador del caso 2 y del botón de revisión.

**Estimación global: 17% → 19% (+2).** Justificación: segundo caso jugable de punta a punta en la interfaz (probado en navegador) y envío a la cola de revisión existente probado contra la RPC real en PostgreSQL desechable. Sin instalación remota ni uso real todavía.

### B2 · prueba de navegador del caso 2 · 26 octubre 2026
`scripts/detroid-renewal-browser-qa.mjs` (Chromium, handlers reales de `/api/detroid`, servicio real, almacén DRAFT en PGlite; identidad, rate limit y transporte de la RPC de revisión simulados; candidato construido por el `evidenceCandidate` real). **141/141 PASS.** Cubre en ES/EN/PT/FR: selector con dos casos; el cliente envía solo el id del caso y el servidor fija caso y versión; encabezado con el nombre del caso; solo opciones de la escena actual, ya traducidas por el servidor; tres decisiones persistidas; foco en "Capítulo terminado"; sin desbordamiento a 320/360/412/1280 px en claro y oscuro; "Enviar a revisión" → aviso de estado, una sola entrega por intento, petición con solo `id`+`revision`, candidato provisional sin nivel que refleja las decisiones guardadas, reenvío idempotente; recarga conserva el cierre. Negativos: intento sin terminar → 409; caso desconocido → 400; bundle del navegador sin narrativa del caso 2 ni traducciones del servidor; sin errores de consola. Ejecutar con `DETROID_CHROMIUM=<ruta> node scripts/detroid-renewal-browser-qa.mjs`.

**Hallazgo (no corregido aún):** tras recargar, el botón "Enviar a revisión" reaparece aunque el intento ya se envió; el estado solo vive en el cliente. El servidor no duplica la entrega, pero la interfaz debería leer el estado de revisión del servidor (requiere la tabla instalada). NOT RUN: Supabase QA, sesión real, RPC real desde el navegador (cubierta aparte por `detroid-evidence-db-check`), Android. Estimación global: 19% sin cambio.

### B2 · botón "Enviar a revisión" con estado del servidor · 26 octubre 2026
Corregido el hallazgo anterior. `journeyWithReview` (servidor) añade `review` al recorrido de un intento terminado: busca la entrega propia con la misma clave que `submit_detroid_review` (`detroid:<id>:r<revision>`) y si existe revisión humana en `learning_evidence_history`. Estados `not_requested` / `pending_human_review` / `reviewed` / `unknown`; si la fuente no se puede leer (p. ej. tabla sin instalar) es `unknown` y el botón se mantiene, porque el servidor ya deduplica. `/api/detroid?view=journey` y la carga inicial de `/detroid` usan esta lectura; el reproductor ya no guarda estado local de revisión. Nuevo aviso "Revisado" en ES/EN/PT/FR.

QA: navegador caso 2 **153/153 PASS** (incluye: tras recargar se muestra "Enviado a revisión" y no el botón; tras simular la revisión, "Revisado"); navegador caso 1 152/152 PASS; ambos repetidos 3 veces sin fallos. Una ejecución previa del caso 2 falló una vez en `toBeFocused` (foco tras la lectura) y no se reprodujo en 6 ejecuciones posteriores: posible inestabilidad de temporización, sin causa confirmada. detroid-evidence 9/9; `tsc` PASS; `npm test` 1809 PASS / 4 FAIL preexistentes (el fixture de `detroid-page` se actualizó al nuevo contrato de sesión sin cambiar aserciones). NOT RUN: lectura real contra Supabase QA. Estimación global: 19% sin cambio.

### B2 · entregable escrito de cierre · 26 octubre 2026
La escena final pide explicar acuerdos, riesgo y verificación; ahora el reproductor ofrece "Entregable de cierre" (120–6000 caracteres, sin caracteres de control, ayuda visible y asociada por `aria-describedby`) dentro del formulario de envío a revisión. `request_review` exige `id`, `revision` y `closing` exactos; el servidor lo añade al texto de la entrega (`draftForReview`), que es lo que ve el revisor en la cola existente. Cambiar el texto después de enviado produce `REQUEST_CONFLICT` (regla ya existente de la RPC). ES/EN/PT/FR.

QA: navegador caso 2 **161/161 PASS** ×2 (texto corto bloqueado antes de enviar; el revisor recibe el entregable; la petición solo lleva `id`, `revision`, `closing`); caso 1 152/152 ×2; `detroid-evidence-db-check` 4/4; `tsc` PASS; `npm test` 1809 PASS / 4 FAIL preexistentes. NOT RUN: Supabase QA. Estimación global: 19% sin cambio (completa un entregable de B2 ya contado como pendiente; sin uso real todavía).

### B2 · permiso de visibilidad para líderes (decisión del propietario) · 26 octubre 2026
**Decisión:** el admin de cada organización decide si sus líderes ven la información Detroid de las personas a su cargo.

- `supabase/local_qa_drafts/detroid_leader_visibility.DRAFT.sql`: `codezero_private.organization_detroid_policy` con `leader_access` = `none` (predeterminado) | `view` | `review`. Alcance de "líder" = `codezero_private.organization_access` existente (jerarquía y permisos por equipo); Dueño/Admin de la organización y admins de plataforma no se ven afectados; datos personales (`organization_id` nulo) nunca son visibles para líderes. Dos políticas RLS **restrictivas** nuevas sobre `learning_practice_submissions` y `learning_evidence_history` (se suman a las actuales sin modificarlas) ocultan lo Detroid cuando no hay permiso; disparador de revisión exige `review` para revisiones Detroid de líderes (la RPC existente sigue exigiendo `can_manage` y prohibiendo la autorrevisión). `set_detroid_leader_access` solo para Dueño/Admin de esa organización o admin de plataforma, idempotente y auditado en `organization_audit_log`. Reversión documentada.
- Interfaz: sección "Visibilidad de Detroid para líderes" en `/teams/[org]/settings`, solo para Dueño/Admin y solo si Detroid está habilitado; si la configuración no puede leerse, la sección no aparece. Acción `detroid_leader_access` en `/api/company/manage` con valores validados en servidor. Textos EN/PT/FR registrados.
- Limitación: los intentos Detroid siguen siendo personales (el almacén y `submit_detroid_review` cierran el contexto corporativo), así que hoy no existen entregas corporativas que mostrar; esta política es el control previo necesario para habilitarlas.

QA: `scripts/detroid-leader-visibility-db-check.mjs` **5/5 PASS** contra la RLS y la RPC de revisión reales en PGlite (predeterminado oculto para líder y visible para persona/dueño; solo dueño/admin cambia y se audita una vez; `view` lee pero no revisa; `review` revisa; volver a `none` oculta entrega y evidencia resultante sin borrarlas; dueño revisa siempre; revisión de entregas no Detroid sin cambios). `detroid-evidence-db-check` 4/4; detroid-evidence 10/10; `tsc` PASS; `npm test` 1810 PASS / 4 FAIL preexistentes. NOT RUN: Supabase QA/advisors, navegador de la página de ajustes, sesión real. Estimación global: 19% sin cambio (sin entregas corporativas todavía).
