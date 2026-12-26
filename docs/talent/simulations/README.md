# Talent 06 · Simulation Studio + Decision Intelligence

Issue #448. Rama `feature/talent-06-simulations`. PR apilada sobre #455,
commit de contrato `7cded714d9df9e1c1fc1682ddff297ede9ee14ae` (v1.0.0).
No modifica `lib/talent/core`, autorización compartida, motores, migraciones,
catálogo público, asignaciones ni progreso educativo. Sin acceso a producción.

## Implementación

- `/talent/simulaciones`: evaluación **facilitada** por staff autorizado. Cuatro
  puestos, roleplay con justificación, confianza autodeclarada y ayuda registrada.
  Tres etapas con dos decisiones cada una; presiones y dependencias crecientes.
- `catalog.ts` crea contenido nuevo **sintético**, consumiendo `AuthoredChapter`.
  `compiler.ts` y `replaySeason()` existentes ejecutan las ramas, consecuencias
  inmediatas/diferidas y contexto acumulado; no hay un segundo motor.
- Una decisión sin verificación deja una alerta en el mundo. La etapa siguiente
  hereda cambios de métricas y puede terminar en recuperación. El informe muestra
  decisiones, contexto, consecuencias y alternativas. El contrafactual sustituye
  una decisión y continúa verificando en los pasos restantes; muestra su política
  ilustrativa y no altera el intento observado.
- `rubric.ts`: priorización 40%, criterio 40%, coordinación 20%. Cada elección
  recibe anclajes editoriales 0/2/4. Puntuación por criterio = media / 4 × 100,
  redondeada; total = suma ponderada, redondeada. Las métricas de negocio ficticias
  NO puntúan a personas. El texto, la confianza y el uso de ayuda no reciben nota
  automática: la persona revisora considera la justificación y puede ajustar cada
  criterio, conservando la nota original y un motivo. No hay rechazo automático.
- Team Scenario Simulator registra una decisión **colectiva** por paso. El
  facilitador documenta roles, desacuerdos y consenso; no infiere capacidades
  individuales. Team Challenge Arena contrasta 2–12 recorridos completos del mismo
  caso/versión/expediente autorizado, sin ranking de contratación. No ofrece salas
  multijugador, chat ni evaluaciones individuales deducidas del consenso.
- Talent Gap Bridge propone prácticas para criterios inferiores a 75, enlazadas
  a fuente y tema curricular. No matricula, asigna, certifica ni cambia estados
  educativos. El umbral 75 es editorial experimental, no una norma validada.

## Procedencia y límites editoriales

Se leyó `lib/position-curricula/published.json` en el commit base: nueve programas,
separados del catálogo Prisma experimental de 16 puestos. Se usan cuatro claves
existentes. Las referencias que orientaron los casos y la revisión son:

| Puesto | Fuente existente | Tema de referencia |
| --- | --- | --- |
| Customer Support | `lib/position-curricula/roles/customer_support.json` | Resolución documentada de una cola de casos |
| Customer Success | `lib/position-curricula/customer-success.json` | Adopción y salud; comunicación y expectativas |
| Account Manager | `lib/position-curricula/roles/account_manager.json` | Negociación de renovación con objeciones |
| Product Specialist | `lib/position-curricula/roles/product_specialist.json` | Demo guiada por caso de uso |

Los archivos de roles incluyen `editorial-draft`, revisión y calibración pendientes.
La presencia del puesto en el catálogo público no valida estos nuevos casos, ni
sus pesos o anclajes. El informe registra `synthetic: true` y
`validation: pending_verification`. No se afirman competencias verificadas,
validez predictiva ni equivalencia con rendimiento real.

`status: approved` en el contrato narrativo habilita únicamente el replay técnico
de estos nuevos casos aislados; NO constituye aprobación editorial/comercial.
La entrada permanece bloqueada por una compuerta editorial independiente, OFF.
Antes de habilitar un piloto: revisar contenido, accesibilidad, anclajes y
calibración con especialistas; mantener explícito su carácter sintético.

## Autorización y activación (OFF por defecto)

Requiere simultáneamente:

1. `TALENT_ENABLED=1`, flags de organización `talent.core` y `talent.assessments`,
   sin kill switch compartido que desactive el frente.
2. `TALENT_SIMULATIONS_ENABLED=1` y `TALENT_SIMULATIONS_EDITORIAL_APPROVED=1`.
3. `TALENT_SIMULATIONS_SIGNING_SECRET`: secreto exclusivo del servidor, de al menos
   32 caracteres aleatorios. Sin él no se puede iniciar una evaluación. Nunca usar
   el secreto de fixtures de las pruebas. Rotarlo invalida sesiones en curso.
4. Sesión verificada y permiso `assessments.write`; consulta de la postulación con
   RLS, organización explícita y consentimiento `assessments` vigente.

El contrato v1 no da lectura del consentimiento a hiring_manager. Por tanto,
**owner/recruiter** son los facilitadores efectivos de esta versión. No se elude
esta limitación con `service_role`; si frente 01 amplía el contrato, volver a
probar ese rol. Candidatos no acceden a rúbricas ni evaluaciones internas.

POST `/api/talent/simulations`: `start`, `decide`, `counterfactual`, `arena`, `save`,
`load`. Exige JSON y Origin exacto, devuelve no-store y errores acotados. Cada
operación vuelve a comprobar alcance y consentimiento. Sesiones HMAC-SHA256
ligadas a usuario, organización, postulación y vencimiento de dos horas. Solo se
aceptan comandos del motor; estado, contexto y notas se recomputan en servidor.
No hay almacenamiento de tokens en localStorage. La sesión activa está en memoria
de la pestaña: recargar antes de guardar requiere reiniciar. No se ofrece vigilancia
de examen, antitrampas ni bloqueo transaccional de bifurcaciones entre pestañas.
Reutilizar un token anterior permite explorar un prefijo, pero un resultado ya
guardado no se puede reemplazar con otro transcript o revisión bajo el mismo UUID.

## Persistencia e integración con Evidence Room (frente 05)

`evidenceArtifact()` produce `talent.simulation.evidence.v1`: tenant, postulación,
transcript, rúbrica, huellas de capítulos y revisión humana. Se almacena como una
fila de `talent_assessments`: `id = simulationId`, `competency = simulation:<puesto>`,
`score` revisado, `notes` JSON, `recommendation = null`. Una sola inserción atómica;
reintento idéntico devuelve la misma evaluación; contenido distinto produce
`TALENT_IDEMPOTENCY_CONFLICT`. La UI recupera por evaluación + organización +
postulación mediante RLS y vuelve a calcular el informe comprobando sus huellas.

No se requiere una nueva tabla ni una fila `talent_evidence` ficticia sin archivo.
El frente 05 puede consumir la evaluación por su `competency` y esquema de `notes`,
o usar `loadSimulation()`, siempre con su autorización. El lector local y la
descarga JSON ya funcionan; la composición dentro de la UI ajena de Evidence Room
queda como dependencia del frente 05. El artefacto limita `notes` a los 8.000
caracteres del contrato; razones a 300 y revisión general a 600. No trunca texto.

Los informes recuperados son internos, no enlaces públicos. Una revocación de
consentimiento bloquea este flujo; la política de retención/eliminación de notas
existentes sigue perteneciendo al contrato/portal, no se inventa aquí.

## Versiones y reproducción

`SIMULATION_VERSION=1`, `talent-simulation-rubric-1`. Los comandos y variantes del
compilador determinan el replay; las huellas impiden reinterpretar silenciosamente
evidencia antigua. Para cambiar contenido o anclajes: conservar la implementación
v1, añadir versión y resolución histórica, y actualizar fixtures; nunca editar
contenido publicado bajo el mismo número. Una versión no disponible falla cerrada.

Fixtures completos: `tests/fixtures/talent-simulation-paths.v1.json`.

| Recorrido | Decisiones | Total | Ramas finales |
| --- | --- | --- | --- |
| support-prudent-v1 | verificar/coordinar alternados | 75 | cierre/cierre/cierre |
| success-recovery-v1 | dos decisiones sin verificar, luego verificar/coordinar | 50 | cierre/recuperación/recuperación |
| account-pressure-v1 | coordinación, verificación, compromiso, verificación, coordinación, verificación | 65 | cierre/cierre/recuperación |

## Validación reproducible

```sh
npm ci --ignore-scripts
npm run typecheck
npm run test:talent:simulations
npm run test:talent
npm run test:talent:db
npx playwright install --with-deps chromium
npm run test:talent:simulations:browser
```

El script de navegador reutiliza la técnica de `scripts/detroid-player-browser-qa.mjs`:
compila el componente real y atiende requests con el handler real, adaptador real
y PostgreSQL PGlite con la migración/RLS real del contrato. Solo la identidad
verificada, el transporte Supabase y el baseline previo son fixtures sintéticos.
No usa un API de simulación falso ni conecta con una base remota.

`evidence/` contiene resultados de tres recorridos, trazas JSON, capturas y matriz
de checks. `.github/workflows/talent-simulations-qa.yml` repite la validación sin
secretos ni despliegues. Esto no certifica cookies reales de Supabase, routing Next
completo, ni baseline productivo. #455 exige QA con esquema real antes de fusionar
los frentes; esa dependencia sigue abierta. Revisión humana independiente de QA
y calibración editorial siguen pendientes. No fusionar ni desplegar como parte
de esta entrega.

Rollback funcional: apagar `TALENT_SIMULATIONS_ENABLED`; no hay migraciones propias
que revertir ni estados académicos que restaurar.
