# Interview OS y Talent Evidence Room — frente 05

Issue: #447. Base exacta: PR #455, commit `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`.
Rama: `feature/talent-05-assessment`. Contrato base consumido: 1.0.0, sin modificar
`lib/talent/core/**`, `lib/talent/server/authz.ts` ni las migraciones del frente 01.

## Uso

Entrada: `/talent/{organizationId}/assessment`. La sesión debe tener rol talent y acceso
a la vacante. Se requieren el interruptor global existente y los flags por organización
`talent.core`, `talent.assessments` y `talent.interviews`. Todos permanecen apagados por defecto.
No se provisionaron flags, roles, datos reales ni recursos de producción.

1. Seleccionar una postulación existente y uno de los nueve programas oficiales; crear
   el expediente con una plantilla oficial (owner/recruiter), o usar una rúbrica publicada.
   Hiring managers pueden evaluar únicamente postulaciones de sus vacantes asignadas.
2. Registrar respuestas, notas internas, justificaciones y documentos vinculados. Se
   puede guardar un preliminar incompleto. Un dato desconocido conserva valor nulo.
3. Las preguntas objetivas oficiales generan una calificación automática preliminar
   de conocimientos (0–100), con cobertura explícita. No califican automáticamente la
   habilidad observable. Esta última usa anclajes de 1–4 y validación humana explícita.
4. Validar como persona evaluadora exige registrar todos los criterios, una justificación
   por criterio y una recomendación. Un criterio puede quedar «Sin observar» con explicación.
5. Consultar resultados por competencia, fortalezas, brechas observadas y criterios sin
   observar. Cada consulta muestra la versión de evaluación y de rúbrica, autor y fecha.
6. Registrar opiniones del Hiring Committee sobre una revisión humana específica.
   Las opiniones se agregan al historial; ninguna cambia la etapa de la postulación.
7. Comparar de 2 a 10 postulaciones distintas de la misma vacante y **la misma rúbrica
   inmutable**. Se muestra cobertura junto al resultado, sin ordenar ni seleccionar personas.
8. Exportar la versión consultada para el cliente de la vacante. Requiere owner/recruiter,
   revisión humana y consentimiento vigente `sharing_with_client`. Cada exportación crea
   un evento de auditoría; volver a exportar después de revocar consentimiento falla.

La interfaz lista las 100 postulaciones y expedientes más recientes con acceso, con ese
límite visible. Los documentos y revisiones de un expediente se consultan completos.

## Fuentes y nueve plantillas

`lib/position-curricula/published.json` es el único catálogo permitido:

| Clave | Programa | Fuente curricular |
|---|---|---|
| customer_success | Customer Success | customer-success.json, cs-lesson-applications.json y exam-transfer.json |
| onboarding | Onboarding Specialist | roles/onboarding.json |
| account_manager | Account Manager | roles/account_manager.json |
| customer_support | Customer Support | roles/customer_support.json |
| tech_support_l3 | Tech Support | roles/tech_support_l3.json |
| key_account_manager | Key Account Manager | roles/key_account_manager.json |
| product_specialist | Product Specialist | roles/product_specialist.json |
| project_manager | Project Manager | roles/project_manager.json |
| manager_team_lead | Managers y Team Leads | roles/manager_team_lead.json |

Las rutas de la tabla son relativas a `lib/position-curricula/`. Cada plantilla contiene
15 criterios: la primera lección de cada nivel oficial. No pretende sustituir el currículo
completo ni ser una certificación de desempeño. Competencias: las del `sharedSource`
oficial en `lib/role-training-content.ts`. Objetivo, caso, entregable y pregunta objetiva
provienen de las fuentes. Para CS se conserva la clave de respuesta de exam-transfer
que define `lib/position-curriculum.ts` (opción inicial 0); para los otros ocho programas
se usa `exercise1.correctIndex`.

Complejidad inicial por nivel curricular: 1–5 fundamental, 6–10 aplicada, 11–15 estratégica.
Los anclajes adaptan la escala de práctica existente al objetivo y entregable de cada
puesto. Pesos iniciales iguales, normalizados al calcular resultados; son editables.
Son decisiones iniciales de diseño, **no pesos ni equivalencias de seniority validados**.
Los campos editoriales de las fuentes conservan revisión pendiente, aunque el catálogo
canónico los publique. Se mantiene esa advertencia visible.

`node scripts/talent-05-templates.mjs` genera el snapshot
`lib/talent/assessment/official-templates.json`; `--check` detecta deriva byte a byte.
Cada criterio conserva archivo, clave, nivel y actividad; cada versión incluye SHA-256
de sus fuentes. Un cambio del algoritmo de extracción exige incrementar su versión.
El catálogo experimental Prisma no se importa ni se consulta.

Owner/recruiter puede copiar, editar y publicar otra versión (criterios oficiales,
pesos, observables, preguntas y anclajes). Debe cambiar su identificador de versión.
Las competencias y referencias curriculares se validan contra la fuente oficial.
Editar nunca cambia las rúbricas o evaluaciones ya utilizadas.

## Persistencia y seguridad

La extensión aditiva está en `scripts/talent-05/schema.sql`, **fuera de las migraciones
propiedad del frente 01**, para su revisión e integración como nuevo contrato.

| Tabla | Función |
|---|---|
| talent05_rubrics | Definición completa e inmutable, versión y procedencia |
| talent05_runs | Postulación y rúbrica fijada para la evaluación |
| talent05_revisions | Respuestas, notas, evidencias, resultados humanos y versión consecutiva |
| talent05_documents | Documentos internos protegidos, bytes, hash y autorización de metadatos |
| talent05_committee | Opiniones humanas con razón y referencia a revisión |
| talent05_exports | Autor, fecha, cliente y revisión de cada exportación autorizada |

Todas tienen RLS; no hay acceso anónimo, de candidato ni de miembros ajenos a talent.
Las referencias internas usan FKs compuestas por organización. No se conceden UPDATE
ni DELETE; los historiales son append-only. El servidor usa el cliente Supabase de
la sesión con RLS; no usa service role para estos datos. Los triggers fijan la fecha
de auditoría y rechazan suplantación de autor. No se agrega SECURITY DEFINER.

Las revisiones usan versión esperada + 1, bloqueo transaccional y unicidad
`(organization_id,run_id,version)`. Un guardado obsoleto devuelve conflicto; el borrador
permanece en el navegador hasta recargar. Actualizar adjuntos o calendario conserva el
borrador y su versión esperada, evitando sobrescribir cambios concurrentes.
La validación de SQL también impide notas fuera de rango, criterios duplicados,
referencias a documentos de otra postulación y validaciones humanas incompletas.

Los documentos de este primer adaptador se almacenan en PostgreSQL como contenido
base64 limitado a 5 MiB, con SHA-256 comprobado por SQL. La API limita el cuerpo por
stream, comprueba MIME/firma y nombres, y devuelve descarga como attachment con
nosniff y no-store. No hay bucket público, URL permanente ni contenido en localStorage.
La base necesita respaldar estos bytes; base64 agrega aproximadamente 33% de tamaño.
La API nunca lista los bytes al consultar el expediente. Este adaptador no realiza
análisis antivirus; no se previsualizan ni ejecutan documentos.

El export JSON usa una lista explícita de campos: resultados, competencias, recomendación
humana revisable y metadatos de documentos marcados compartibles por owner/recruiter.
No incluye notas internas, respuestas literales ni bytes de adjuntos. No se crea un
enlace público ni se envía un mensaje al cliente; el personal entrega el archivo autorizado.
Los archivos descargados previamente no pueden revocarse; la revocación corta futuras
exportaciones. Los adjuntos completos siguen accesibles solo al personal autorizado.

## Calendario e integraciones

`CalendarAdapter` define el límite de integración. `ICalendarAdapter` genera ICS con
UID estable, UTC, duración y cancelación. La programación se persiste en
`talent_interviews` del frente 01; solo owner/recruiter puede crear o cambiar estado.
La interfaz explica la zona local del navegador y guarda UTC. El ICS omite nombres de
candidatos y notas. Google/Outlook pueden importar el archivo; no se solicitó ni se
configuró OAuth, sincronización bidireccional ni envío de invitaciones.

## QA reproducible y límites

Comandos ejecutados:

```sh
npm ci --ignore-scripts
npm run test:talent
npm run test:talent:db
npm run test:talent:05
npm run typecheck
CHROMIUM_PATH=/usr/bin/chromium npm run test:talent:05:browser
```

- 9 pruebas de dominio: nueve programas/procedencia, rúbricas, desconocidos, ponderación,
  validación humana, scoring automático separado, comparación, documentos y calendario.
- 17 bloques de PostgreSQL en PGlite: esquema real de #455 sobre su stub de baseline,
  RLS, roles, aislamiento, integridad, versiones, comité, consentimiento/revocación,
  persistencia tras reinicio y rollback/reaplicación. Ningún proyecto remoto es consultado.
- `tests/talent-05-flow.mjs`: ruta y servicio reales contra PostgreSQL PGlite; solo
  resolución de sesión y transporte Supabase se sustituyen por un adaptador de pruebas.
  Verifica CSRF, flags, creación, conflicto, upload, validación, comité, consentimiento,
  exportación, ICS, descarga, candidato y acceso entre empresas/vacantes.
- Navegador Chromium: componente React real, API de fixtures explícitos. Carga, edición,
  guardado preliminar, validación humana, no observado, upload; sin errores de consola
  ni overflow del documento en 360/390/768/1440 px. No representa login contra Supabase.
- Typecheck completo: pasa. La fundación mantiene sus 9 pruebas de contrato y 13 bloques
  de base. No se ejecutó build completo ni QA con credenciales de producción.

Evidencia: [directorio](evidence/talent-05/), capturas con datos de prueba y
`browser.json`. Workflow separado: `.github/workflows/talent-05.yml`.

**CI alojada bloqueada por la cuenta:** el run
[41593855870](https://github.com/Garciloga/codezero/actions/runs/41593855870)
del commit de implementación `18033dfd1bf3a41c3898c77c709fb84cfc5acae6` no inició
ningún paso. GitHub informó: “The job was not started because recent account payments
have failed or your spending limit needs to be increased.” Las pruebas anteriores
corresponden a la ejecución local, no a un resultado satisfactorio de GitHub Actions.
La configuración de facturación no se modificó.

Antes de habilitar en una empresa real, el frente 01/12 debe revisar esta extensión,
convertirla a migración con su flujo de ownership y bump de contrato, validar el baseline
real de #455 y correr QA en un branch de base. Permanecen pendientes: dos sesiones
Postgres concurrentes reales, asesores del branch Supabase y login/navegador contra
ese entorno. No se aplica schema.sql ni rollback.sql a producción desde este frente.
