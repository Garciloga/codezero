# Nara — certificación de 1,000 preguntas

**Corte:** 16 de noviembre de 2026. **PR #722:** borrador. Sin merge ni despliegue.

## Qué se puede certificar

Una pregunta no se aprueba por encontrar palabras coincidentes en una guía.
Hay tres decisiones aceptables, cada una con evidencia y revisión independiente:

- **Respuesta sustentada:** cita pertinente y literal de guía pública accesible sin sesión, presente en sitemap, comprobada en los últimos 30 días y contrastada con la función real.
- **Abstención por privacidad:** solicita datos personales, empresariales o de otra persona sin permiso de Nara Conocimiento.
- **Abstención por información no disponible:** revisión del producto y del sitio que justifica no ofrecer instrucciones inexistentes o no publicadas.

Las abstenciones actuales **no se aprueban automáticamente**: algunas se deben a guías que aún no existen, aunque la función esté implementada. Las respuestas candidatas tampoco son hechos certificados.

## Estado verificado en esta conversación

| Métrica | Estado |
|---|---:|
| Banco total | 1,000 |
| Respuestas candidatas pendientes de QA humano | 32 |
| Abstenciones pendientes de revisión | 968 |
| Casos certificados independientemente | **0** |
| Regresiones, prueba JS aislada | 135/135 |
| Challenge de desarrollo, prueba JS aislada | 24/24 |
| Negativas, prueba JS aislada | 8/8 |
| Paráfrasis nuevas, FAQ exacta | 2/29 |
| Guías publicadas verificadas por HTTP | NO VERIFICADO |
| Suite completa de Node / CI | NO APROBADA |
| Despliegue de cambios PR #722 | NO |

Vercel enlaza garciloga.com a un despliegue de main con estado READY; eso no confirma accesibilidad ni contenido de las guías y no refleja los cambios de esta PR.

## Control técnico implementado

- `scripts/lib/nara-customer-certification-gate.mjs`: valida 1,000 preguntas y 50 categorías de 20; cobertura del mismo SHA; evidencia pública literal vigente; dos revisores independientes por consulta; privacidad; disponibilidad real; aprobación del propietario y siete controles globales.
- `scripts/nara-customer-certification-gate.mjs`: CLI de solo lectura que informa faltantes y escribe `.cache/nara-customer-certification-gate.json`; `--strict` termina con código no cero mientras la puerta no está lista.
- `tests/nara-customer-certification-gate.test.mjs`: rechaza citas ausentes u obsoletas, simulaciones con revisores repetidos, revisiones automáticas, referencias de otro commit, faltantes de CI y decisiones incompletas.

**Controles globales:** `node_unit_suite`, `security`, `tenant_isolation`, `source_provenance`, `regression`, `fresh_sitemap`, `independent_review_protocol`.

## Evidencia local pendiente (en .cache, no publicar secretos)

| Archivo | Propósito |
|---|---|
| `nara-customer-question-coverage.json` | Respuestas, citas y evidencia local asociadas al SHA |
| `nara-customer-independent-reviews.json` | Dictámenes de dos personas revisoras por pregunta |
| `nara-public-live-guide-crawl.json` | Texto real, HTTP 200 público, sitemap y frescura de 61 guías |
| `nara-certification-check-evidence.json` | Resultados y enlaces de los siete controles del commit |
| `nara-certification-owner-approval.json` | Aprobación final del propietario para el mismo SHA |
| `nara-customer-certification-gate.json` | Reporte de faltantes; nunca equivale a despliegue |

La puerta automática verifica estructura, no autentica por sí misma la identidad de revisores. La auditoría final debe verificar la independencia de los dictámenes. **Nunca rellenar artefactos con aprobaciones inventadas** para obtener una cifra artificial.

## Ejecutar desde un checkout del mismo commit

```sh
export GITHUB_SHA="$(git rev-parse HEAD)"
node scripts/nara-customer-question-coverage.mjs
node scripts/nara-customer-certification-gate.mjs
node --test tests/nara-customer-certification-gate.test.mjs
node scripts/nara-customer-certification-gate.mjs --strict
```

En el estado actual, el último comando **debe fallar**; es una condición de seguridad, no un problema que se pueda eludir.

## Trabajo obligatorio para avanzar

1. Resolver o diagnosticar los fallos de CI y ejecutar las pruebas Node reales del mismo SHA. Las ejecuciones consultadas mostraron failure, sin pasos/logs recuperables.
2. Revisar semánticamente las 32 respuestas candidatas contra las pantallas y reglas implementadas. Priorizar privacidad, permisos, pagos, Time Off y asistencia.
3. Clasificar y revisar las 968 abstenciones: privacidad, información de producto no publicada, función inexistente o consulta ambigua.
4. Añadir guías solo para funciones comprobadas, con botones y mensajes reales, y volver a probar las 1,000 preguntas.
5. Evaluar con preguntas nuevas y revisores independientes: las 29 paráfrasis existentes muestran baja generalización.
6. Verificar HTTP real, frescura del sitemap y permisos multitenant, luego obtener aprobación del propietario.

**Estado:** NO GO. Sin pruebas reales y doble revisión no se puede afirmar que 1,000/1,000 están certificadas.

## Bloque siguiente — comprobación HTTP y cotejo de CI

En Vercel, `garciloga.com` sigue asignado a un despliegue `READY` de
`main` (commit `c3ee02211d8fddf1550ca3174cd567215ccdf70f`). Eso
**no** equivale a comprobar el contenido del sitio ni a aprobar Nara.

Se revisaron ejecuciones recientes de GitHub: **CodeZero CI y CodeZero
Security fallan también en main**, no solo en la PR #722. Al consultar
un job fallido, la respuesta mostró `runner_name` vacío y `steps: []`,
con duración de pocos segundos. **Causa indeterminada**, requiere
revisión del entorno de Actions (configuración, cuota, facturación o
disponibilidad de runners), no es evidencia de fallo del código.

Se añadieron archivos de solo lectura:

- `scripts/lib/nara-public-live-guide-crawl.mjs`: fetch sin credenciales
  ni redirecciones, exclusivamente `https://garciloga.com/sitemap.xml`
  y las 61 rutas de guías enumeradas en el código.
- `scripts/nara-public-live-guide-crawl.mjs`: escribe
  `.cache/nara-public-live-guide-crawl.json`, devuelve salida no cero
  si alguna guía/sitemap está incompleta, inaccesible o no contiene
  las FAQ exactas esperadas.
- `tests/nara-public-live-guide-crawl.test.mjs`: casos con respuestas
  HTTP simuladas de 61 páginas, login/redirección, MIME inesperado,
  contenido excesivo y URL fuera del sitemap.

El verificador de certificación ya no admite 61 rutas arbitrarias:
exige **las 61 URL correctas**, HTTP 200 sin login, sitemap, texto
comprobable y **primera/última FAQ** de cada guía. Los controles
rechazan un conjunto sintético de 61 URL inventadas o páginas de login.
Las pruebas en este apartado todavía no se ejecutaron en un checkout
Node real; sí se comprobó la lógica esencial con un harness JS aislado.

**Estado real:** herramientas de navegación externa no pudieron acceder
al sitemap o a dos páginas de guía. No es prueba de que el sitio no
funcione para usuarios; es una limitación de la comprobación. Por tanto
el conteo de guías HTTP verificadas sigue en **0 de 61**.

## Cola de revisión de las 32 respuestas candidatas

`docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json` contiene, para cada
candidata, pregunta, categoría, URL, extracto literal del código público,
prioridad, y campos explícitos de revisión en blanco. La fuente local
se corroboró mediante el recuperador en una prueba aislada; **ningún
fragmento confirma por sí solo que la función exista hoy en producción**.

```sh
node --test tests/nara-public-live-guide-crawl.test.mjs tests/nara-customer-certification-gate.test.mjs tests/nara-candidate-review-queue.test.mjs
node scripts/nara-public-live-guide-crawl.mjs
node scripts/nara-customer-question-coverage.mjs
node scripts/nara-customer-certification-gate.mjs --strict
```

Sin doble dictamen independiente, pruebas de seguridad y sitemap válido,
el último comando debe fallar. No se ha hecho merge ni despliegue.

## Bloque 12 — cola exhaustiva de abstenciones (estado vigente)

- **32** respuestas candidatas pendientes y **968** abstenciones pendientes.
- **87** citas no pertinentes documentadas; ninguna responde sin evidencia.
- Se añadió una FAQ real de Time Off para configurar beneficios con
  acumulación y permisos «Sin saldo acumulable / sin límite anual».
- Se bloquearon dos citas que no daban respuesta a «hora incorrecta
  en una checada» ni «notificaciones Android».
- `NARA_ABSTENTION_REVIEW_QUEUE.json` distribuye **las 968** consultas
  en cinco colas de revisión: 3 privadas, 87 citas improcedentes,
  79 internas/comerciales, 138 con pista de guía existente,
  661 que requieren revisión de producto o una guía nueva.
- `scripts/nara-abstention-review-queue.mjs` genera reportes JSON y CSV
  seguros para revisión humana. No publica guías ni aprueba preguntas.
- **135/135** regresiones de fuente en evaluación aislada;
  **24/24** del challenge de desarrollo y **8/8** controles negativos.
- QA real de permisos, sitio HTTP, Node CI, doble revisión y aprobación
  independiente siguen pendientes. **0/1,000 certificadas**.

## Bloque 13 — tres trazas estáticas Time Off

Se inspeccionó `app/asistencia/ausencias/policy-configurator.tsx` en la misma rama del PR
y se registraron tres candidatas aún pendientes de revisión en
`docs/nara/NARA_TIME_OFF_STATIC_SOURCE_TRACES.json`:

- **#461:** pantalla «Constructor de políticas Time Off», selección de tipo/nombre
  y creación mediante `/api/v1/leave/policies`.
- **#476:** opción «Copiar para personalizar» y texto de creación de nueva
  política que mantiene el historial de la anterior. No se ha auditado el
  backend ni probado la integridad del libro mayor.
- **#511:** selector «Cómo se acumula el beneficio», opción
  `NONE_UNLIMITED` y aviso explícito de que crear una política no concede
  derechos ni saldos hasta su asignación y contabilización.

Para cada cita se guardaron ruta, SHA de blob, línea y texto literal; el
nuevo `tests/nara-timeoff-static-source-traces.test.mjs` comprueba esos
anclajes contra el fichero de código, la pregunta original y la cola canónica.
**Este test está escrito pero NO EJECUTADO en el checkout completo.**

Ahora hay **10 casos con traza de código estático** (7 previos + 3 nuevos).
El banco sigue en **32 candidatas + 968 abstenciones, 0/1,000 certificadas**.
Ninguna traza valida permisos, sesión, tenant, API, contenido publicado,
revisión humana o disponibilidad en producción. Se intentó abrir
`/sitemap.xml` y `/guias/politicas-time-off` por herramienta web sin acceso;
las comprobaciones HTTP públicas continúan en **0/61**, no se interpreta como
fallo confirmado del sitio. No se han tocado flags ni datos reales, y el PR
permanece sin merge ni despliegue.

## Bloque 14 — privacidad, mínimos de seats, historial y fuentes de Nara

Evidencia del código registrado en
`docs/nara/NARA_PRIVACY_BILLING_ACCESS_SOURCE_TRACES.json`
para cuatro respuestas candidatas aún NO certificadas:

- **#907 privacidad:** `app/privacy-requests/page.tsx` exige sesión, ofrece
  «Rectificación de datos», usa categoría privacidad y envía al endpoint de
  soporte. `app/api/support/tickets/route.ts` valida usuario y bloquea
  adjuntos para privacidad antes de llamar a `mutate_support_ticket`.
  No se verificó escritura de ticket en entorno real, identidad ni plazos.
- **#927 mínimo empresarial:** `app/teams/seats/page.tsx` comunica 5
  personas incluyendo al responsable; `app/teams/seats/purchase.tsx`
  configura mínimo 5; `lib/seat-policy.ts` define `MINIMUM_TEAM_SEATS=5`,
  y `app/api/stripe/seats/route.ts` exige `validSeatQuantity` también
  en servidor. No hubo pagos ni validación de Stripe real.
- **#175 roles y accesos:** `app/teams/[organizationId]/[section]/page.tsx`
  contempla «Puestos y permisos» e «Historial de cambios», restringe
  esas secciones a `owner/admin` y consulta `organization_audit_log`
  por organización. No se ha probado cobertura de eventos ni RLS.
- **#787 citas Nara:** `app/api/nara/conocimiento/route.ts` exige sesión,
  obtiene registros de `nara_site_search` y devuelve `sources` con
  `lastVerifiedAt`. No se comprobó presentación al usuario ni contenido
  real de las fuentes.

**35/35** extractos nuevos cotejados aisladamente con las líneas y SHA
de blob de ocho archivos en la rama. Se añadió
`tests/nara-privacy-billing-access-source-traces.test.mjs` para
rechazar cambios inadvertidos, sin aprobación automática; **suite Node no
ejecutada**. Total: **14/32 candidatas con trazas estáticas** (7 + 3 + 4),
**32 candidatas, 968 abstenciones y 0/1000 decisiones certificadas**.

Intento web de tres URL públicas (sitemap y dos guías) no accesibles por
la herramienta: **0/61 verificadas**, lo que no confirma caída del sitio.
No se realizaron merge, despliegue, SQL remoto, cobros ni cambios de
modelo en producción. El PR permanece **draft/NO GO**.

## Bloque 15 — cobertura estática de 31 candidatas, brecha semántica #651

Se añadieron **17 trazas estáticas más** en cinco archivos por dominio
(Presence/offline, horas extra/correcciones, Time Off/cuenta,
documentos y avisos/exportación/soporte). Los fragmentos se tomaron de
archivos actuales de código y fijan rutas, líneas, extractos y SHA de
blob para **107 anclajes**.

**Resultado acumulado:** **31 de 32** respuestas candidatas poseen una
referencia técnica de código; las **31 siguen sin aprobar**. Algunas
trazas verifican la existencia de una pantalla o control, pero no validan
que el paso funcione, los permisos, ni la pertinencia completa de la
respuesta. Test nuevo:
`tests/nara-block15-static-source-traces.test.mjs` (**escrito, NO RUN
en checkout Node completo**).

La candidata **#651** (evaluar una habilidad mediante actividad práctica)
no fue incluida como traza aprobada: la guía distingue la práctica de
las evaluaciones oficiales, y el código de `/practice` dice
expresamente que sus ejercicios y borradores no acreditan dominio,
no cuentan como examen y no modifican el avance oficial. Se documentó
el caso en `docs/nara/NARA_651_PRACTICE_ASSESSMENT_REVIEW.json`.
Antes de responder positivamente se debe rastrear una ruta real de
evaluación de competencias y demostrar su funcionamiento y relevancia;
hasta entonces, revisión semántica pendiente. No convertirlo en una
respuesta inventada.

Se mantiene el estado formal: **32 candidatas, 968 abstenciones,
0/1,000 decisiones independientemente certificadas, NO GO**.
Permanecen pendientes Node/CI real, revisión humana independiente,
permisos multitenant, sitio/sitemap y pruebas funcionales. No merge,
despliegue, pagos, SQL remoto ni modificación del motor en producción.

## Bloque 16 — #651 contrastada con evaluación formal y 32 trazas estáticas

La pregunta **#651** («¿Puedo evaluar una habilidad mediante una actividad práctica?») requería
separar dos experiencias distintas. Se corroboró en el código de la rama:

- **`/practice`:** simulaciones y casos ficticios; su progreso privado **no**
  reemplaza evaluación oficial ni acredita competencias.
- **`/role-training`:** actividades asociadas a competencias y entregas con
  autoevaluación provisional, proyectos para revisión humana y rúbrica de
  0 a 4 por competencia. El backend de envío registra solicitudes vía
  `submit_training_practice`; el de revisión verifica usuario, alcance,
  ausencia de autorrevisión y delega a `review_training_practice`.
- **Disponibilidad condicionada:** `roleTrainingEnabled` exige
  `CODEZERO_ROLE_TRAINING=1` y un espacio permitido; en producción
  también exige `CODEZERO_ROLE_TRAINING_PRODUCTION=1` y la comprobación
  correspondiente. No se ha demostrado que estos flags estén activos
  para los clientes.

Se añadió `docs/nara/NARA_651_FORMAL_ASSESSMENT_SOURCE_TRACE.json` con
**31 anclajes** en seis archivos, cotejados aisladamente contra sus SHA y
líneas de código (**31/31**). El paquete de revisión
`docs/nara/NARA_651_PRACTICE_ASSESSMENT_REVIEW.json` contiene una
respuesta segura *propuesta* para revisión humana; ni la fuente pública
actual ni la respuesta quedan aprobadas por este análisis.

**Cobertura estática completa:** 32 IDs únicos de 32 candidatas, **202
anclajes de código** en nueve archivos de trazas. Se creó
`tests/nara-all-32-static-source-traces.test.mjs` para verificar
integridad, correspondencia con el banco y ausencia de autoaprobación.
El test está versionado pero **NO RUN** en un checkout Node completo.

Sigue faltando comprobar el producto en sesión autenticada, flags de
producción, separación entre organizaciones, función real de evaluación,
sitemap y guías públicas, suite Node/seguridad y dos revisores humanos.
Desde la herramienta de navegación pública no fue posible acceder
al sitemap ni a la guía de práctica: **0/61 guías HTTP verificadas**.
No significa que la web esté caída.

**Certificación global sigue 0/1,000**:
32 candidatas requieren dictamen y 968 abstenciones también.
Ninguna evidencia fue aprobada independientemente. Puerta **NO GO**,
sin merge ni despliegue, SQL remoto, cambios de flags, Stripe o costos.

## Bloque 17 — clasificación de 76 abstenciones P0 sin aprobación

Se filtraron las **76** consultas P0 de las **968** abstenciones del
snapshot previo. Segmentos: **19 roles y permisos, 20 contratos laborales,
18 documentos y archivos, 19 seguridad/privacidad**. Distribución del
origen de abstención: **59 sin guía relacionada, 14 guías candidatas
pendientes de cotejo semántico, 3 citas observadas como no pertinentes**.

La revisión se registra en
`docs/nara/NARA_P0_PRIVACY_ABSTENTION_TRIAGE.json` con **76 IDs únicos**
y sin inventar decisiones humanas. Se inspeccionaron fuentes de código
para **12** preguntas y cotejaron **49/49** anclajes de línea y SHA de
blob en ocho archivos, mediante lectura aislada del repositorio. Esta
inspección NO verifica permisos reales, RLS, endpoints en funcionamiento
ni disponibilidad pública; no sustituye dos revisores.

Se incorporaron **dos preguntas concretas** a la guía existente
`lib/usage-guides/admin.ts`:

- **#161:** diferencia entre roles y dónde consultar la matriz visible;
  limita cada función al rol y evita atribuir a gerentes privilegios de
  propietario.
- **#905:** ubicación de `/privacy` y vía de solicitudes de privacidad,
  sin asegurar que una solicitud borre datos de inmediato.

Las preguntas #161 y #905 también se añadieron al conjunto de regresión
`docs/nara/usage-guide-questions.json`. **La suite Node NO se ha
ejecutado** y el contenido de la rama NO se ha validado por HTTP en
producción: estas respuestas son **borradores de guía, no certificaciones**.

Hallazgos que NO autorizan respuestas definitivas:

- **#259:** la interfaz muestra eventos de descarga, pero eso NO demuestra
  un registro de toda apertura de documento.
- **#903/#918:** controles de acceso en algunas rutas no prueban
  aislamiento entre empresas ni resistencia integral a elevación de
  privilegios.
- **#904:** no afirmar cifrado TLS específico o certificación de
  seguridad sin evidencia de infraestructura.
- **#916:** el aviso de privacidad contempla un proveedor de IA bajo
  condiciones; no prometer que jamás existen tratamientos externos
  sin auditar flags, proveedores y flujos de datos.
- **#913:** no inferir quién puede autorizar transferencias a terceros
  basándose en una guía de Talent u otras citas ajenas.

Prueba de integridad nueva:
`tests/nara-p0-privacy-abstention-triage.test.mjs` (**NO RUN Node**).
La evaluación de **32 candidatas / 968 abstenciones** es un **snapshot
anterior a estas dos FAQ nuevas**; debe recalcularse con el banco de
1,000 preguntas, guías y pruebas del mismo commit. No atribuirse
mejoras de recuperación hasta medirlas. Se mantienen **0/1,000
certificaciones**, sin merge, despliegue, cambios de flags, SQL remoto ni
Stripe. Estado **NO GO**.

## Bloque 18 — 20 contratos P0, guía verificada contra código

Se revisaron **20/20 preguntas de contratos laborales P0**, utilizando
`docs/nara/NARA_ABSTENTION_REVIEW_QUEUE.json` como línea base. El
resultado técnico (no humano) es: **10 flujos identificados en código**,
**8 consultas que combinan flujos distintos o requieren límites
explícitos**, **2 funcionalidades no confirmadas** (avisos automáticos de
vencimiento y plantillas reutilizables). Se documentaron **163/163**
anclajes de fuente coincidentes con líneas y SHA de archivos de la rama,
mediante lectura aislada del conector; no fue una ejecución Node ni QA
con usuarios.

El nuevo documento
`docs/nara/NARA_P0_HR_CONTRACTS_SOURCE_AUDIT.json` presenta el análisis
individual de #221 a #240 sin aprobar respuestas. Se añadió la prueba
`tests/nara-p0-hr-contracts-source-audit.test.mjs` (**NO RUN**).

Se creó la guía
`administrar-contratos-laborales` en
`lib/usage-guides/admin.ts`, con **seis FAQ** (preguntas #221, #222,
#223, #224, #227 y #235) y tres casos de regresión en
`docs/nara/usage-guide-questions.json`. No se ha confirmado que el
nuevo contenido de la rama esté publicado ni que las preguntas sean
respondidas con la guía correcta: debe ejecutarse la suite Node y el
ciclo de consulta del mismo SHA.

Distinciones obligatorias para Nara:

- El **expediente de contratos de RR. HH.** registra tipos, fechas,
  puesto textual, documentos PDF o DOCX de hasta 10 MB y versiones
  de condiciones; admite contratos **consecutivos, no superpuestos**.
- **Propietario y administrador** gestionan contratos; el empleado
  consulta sus propios contratos; un líder de equipo **no** puede
  descargar por defecto contratos privados de RR. HH. Solo se observó
  este límite en código, sin pruebas de pertenencia cruzada.
- El flujo de **firma electrónica simple** del archivero general no
  demuestra firma avanzada, e.firma, validez legal automática ni
  solicitud específica de firma del contrato de RR. HH.
- Se conservan versiones de condiciones, **no está demostrada** una
  función de reemplazo con historial del mismo archivo ni una prórroga
  contractual que actualice su fecha final.
- Que aparezca **«Finalizado»** por transcurso de la fecha no
  demuestra un proceso explícito de baja o notificación automática;
  tampoco se verificaron plantillas o descarga masiva.
- Corregir la fecha de ingreso puede requerir **conciliación** de
  historial de asistencia y saldos. No indicar que modifica de
  inmediato registros históricos.

En todo P0, una guía redactada sin autenticación, aislamiento,
publicación web, revisión jurídica pertinente y dos personas
revisoras **sigue siendo un borrador sin certificar**.

Cobertura de inspección P0 acumulada: **31/76 IDs distintos**
(12 previos + 20 contratos – pregunta #221 repetida), quedan
**45/76** sin inspección técnica por pregunta. El estado
**32 candidatas / 968 abstenciones** es un snapshot anterior a
las nuevas FAQ de los bloques 17 y 18: no atribuir mejoras
hasta recalcular las 1,000 preguntas. **0/1000 certificadas.**
Sin merge, despliegue, SQL remoto, Stripe Live ni gastos. **NO GO**.

## Bloque 19 — documentos y roles, 63/76 P0 inspeccionadas

Se investigaron en la rama **18** preguntas P0 de «Documentos y
archivos» y **19** de «Roles y permisos», contrastando UI, permisos,
endpoints y servicio. Resultado de documentos: **5** flujos
identificables en código, **9** preguntas que necesitan límites
explícitos y **4** funciones no confirmadas (#248, #249, #252, #253).
Resultado de roles: **5** flujos identificables, **9** con alcance
limitado y **5** controles no confirmados (#172, #173, #176, #177,
#178).

Evidencia persistida:
`docs/nara/NARA_P0_DOCUMENT_ACCESS_SOURCE_AUDIT.json`
(**18 preguntas, 119/119 anclajes**) y
`docs/nara/NARA_P0_ROLES_PERMISSIONS_SOURCE_AUDIT.json`
(**19 preguntas, 147/147 anclajes**). Los **266** fragmentos coinciden
con las líneas y SHA de los archivos del repositorio mediante una
verificación aislada; **NO** se corrió la suite Node ni tests reales
de permisos/tenants.

Se añadieron dos FAQ a guías existentes:
- **#243** «¿Cuál es el tamaño máximo permitido por archivo?»:
  archivero general, 10 MB por persona, 50 MB por gestión; no
  confundir con 10 MB del módulo contractual específico.
- **#245** «¿Cómo se organizan documentos por empleado?»:
  archiveros por persona, gestión limitada a equipo directo,
  administración a su organización.

Se agregaron también ambos casos a
`docs/nara/usage-guide-questions.json`. Archivos de prueba
`tests/nara-p0-document-access-source-audit.test.mjs`
y `tests/nara-p0-roles-permissions-source-audit.test.mjs` creados,
**NO RUN** en Node. No hay publicación HTTP comprobada.

Límites esenciales para Nara:

- El archivero general permite algunos tipos de archivo y
  visibilidad `EMPLOYEE_VISIBLE` / `MANAGEMENT_ONLY`. No demuestra
  compartir un archivo exclusivamente con un responsable elegido,
  reemplazarlo preservando versiones, ni marcarlo como aprobado/rechazado.
- Una acción «en lote» en documentos cambia la **visibilidad
  de archivos de una sola persona**, no representa carga masiva
  por departamento. El campo de vencimiento y el indicador de
  próximos a vencer no prueban alertas automáticas.
- La bitácora registra solicitudes de **descarga**, no cada apertura,
  lectura o visualización efectiva.
- Solo la persona puede borrar un archivo suyo y no bloqueado,
  con otras restricciones por firmas; el borrado es **lógico**.
  No afirmar purga definitiva ni política de retención global
  solo por ello.
- Los permisos `Ver`/`Editar` por empleado existen para
  **Time Off y Time Tracking**; editar/operar no habilita
  modificar saldos, políticas ni convertirse en administrador.
  Pocket es presentación, no rol o acceso.
- No se demostró un sistema de copia de roles, invalidación
  inmediata de sesiones tras revocar permiso, veto universal a
  autoaprobación, recuperación del único administrador o
  control independiente de cada exportación. Estos puntos
  siguen bloqueados, sin respuesta afirmativa.

**Acumulado de inspección técnica P0:** 63 IDs únicos de las 76,
equivalentes a 82.9% de esa cohorte. Se cuentan sin duplicados
las 12 inspecciones de bloque 17, 20 contratos del bloque 18,
18 documentos y 19 roles del bloque 19. Quedan **13**
preguntas P0 de seguridad/privacidad sin inspección por
pregunta (cifrado, retención, proveedores, terceros,
incident response, etc.).

**No es avance de certificación:** todas las 76 están sin
dictamen humano independiente, sin validación HTTP y
sin QA autenticado multitenant. El snapshot
**32 candidatas / 968 abstenciones** es anterior a las
FAQ añadidas en bloques 17–19; debe repetirse el análisis
de 1,000 preguntas del mismo SHA. **0/1,000 certificadas.
NO GO.** Sin merge, despliegue, activación ni cambios
de permisos, SQL remoto o Stripe.

## Bloque 20 — 76/76 P0 con inspección inicial, sin certificar

Se cerró la **revisión estática preliminar** de las trece preguntas de
seguridad y privacidad P0 que aún no tenían un expediente específico
(#901, #904, #908–#915, #917, #919, #920). Se contrastó la
declaración pública de privacidad y confianza con controles de
sesión/membresía, rutas de documentos, soporte y bitácoras disponibles
en la rama. No se inspeccionó la infraestructura de producción
ni se ejecutó una prueba de penetración, un respaldo o una restauración.

Archivo independiente:
`docs/nara/NARA_P0_SECURITY_REMAINING13_SOURCE_AUDIT.json`
contiene las 13 preguntas individualizadas y **139/139** anclajes
exactos de SHA/línea cotejados en el conector de GitHub.
Resultado: **3** rutas/información observables, **7**
respuestas con condiciones y **3** garantías sin confirmar:
#904 (versiones/condiciones reales de TLS), #913 (autorización
granular de terceros) y #914 (respaldos y recuperación restaurada).

Se redactaron cuatro FAQ adicionales en
`lib/usage-guides/admin.ts`, dentro de la guía ya existente
`privacidad-y-exportacion-de-datos`, con casos de regresión
en `docs/nara/usage-guide-questions.json`:
- **#908:** retención por categoría; no prometer periodo universal;
  el inventario y la ejecución siguen sujetos a verificación.
- **#915:** reportar posible incidente por el contacto publicado
  en `/privacy` o registrar caso de soporte, sin prometer
  SLA ni confirmar automáticamente una filtración.
- **#917:** consulta a proveedores y transferencias en `/privacy`;
  no inventar región o país concreto de alojamiento por organización.
- **#920:** consultar `/confianza` y `/privacy`;
  se mencionan referencias ISO, **no** certificación obtenida.

La prueba
`tests/nara-p0-security-remaining13-source-audit.test.mjs`
comprueba anclajes, IDs, seguridad de las abstenciones y
presencia de las cuatro FAQ en el corpus de regresión.
Fue **versionada, pero NO RUN en Node**. El nuevo contenido
no tiene confirmación de publicación por HTTP ni se ha
comprobado que Nara recupere una cita relevante de él.

**Criterios de no certificación:** la página de privacidad
declara una adopción progresiva de controles y reconoce
que auditoría/certificación externa no está completada.
La existencia de una bitácora en ciertos módulos
no acredita un registro completo/inmutable de toda
acción sensible. La revocación de **invitaciones** no
demuestra la baja de una membresía activa ni cierre
inmediato de su sesión. El borrado lógico de un archivo
no acredita eliminación completa ni su calendario
de conservación. El rol autorizado a descargar no prueba
una política que prohíba descargas selectivamente.
Una ruta `/privacy-requests` es un mecanismo
de solicitud, no ejecución automática de purga.

**Recuento revisado sin solapamientos:**
76/76 P0 con inspección de fuentes inicial en bloques
17–20: 19 roles, 20 contratos, 18 documentos,
19 seguridad/privacidad. El cotejo cruzado de los
cinco grupos de evidencia dio 76 IDs únicos sin huecos.
Esta cobertura de *investigación preliminar* no
convierte en positivas 76 abstenciones.

**Certificación formal 0/1,000.** Permanecen sin
ejecutar QA autenticada por rol/tenant, comprobación
de infraestructura TLS, restauración de respaldo,
matriz de accesos a terceros, verificación pública,
la suite Node y revisión de dos personas.
La distribución 32 candidatas / 968 abstenciones es
snapshot anterior a las FAQ de bloques 17–20
y requiere reevaluación del banco completo en el
mismo commit. **NO GO**, sin merge, despliegue,
SQL remoto, Stripe ni ajustes de permisos.

## Bloque 21 — preevaluación de 1,000 preguntas y reparación de inventario

La rama integra ahora **63 guías públicas definidas en código**,
**302 preguntas frecuentes** y **146 preguntas de regresión**.
Inspección fuente del banco completo de **1,000** preguntas:
**14** preguntas coinciden literalmente (tras normalizar como
`normalizeText`) con preguntas de FAQ escritas en las guías actuales,
y **986** no coinciden textualmente. La correspondencia no equivale
a una respuesta de Nara, a su corrección, ni a certificación:
no se ha invocado en esta sesión la recuperación
`siteAnswerTrained` sobre las 1,000 preguntas.

El diagnóstico está en
`docs/nara/NARA_1000_BLOCK21_EXACT_FAQ_ALIGNMENT.json`
con ID, fuente y línea por cada coincidencia, SHA de los cinco
archivos de guías, y cinco indicadores de **NO VERIFICADO**.
Nuevo test de regresión:
`tests/nara-block21-faq-alignment.test.mjs` (**NO RUN Node**).

Los IDs con coincidencia exacta son:
`161, 221, 222, 223, 224, 227, 235, 243, 245, 905, 908, 915,
917, 920`; no son 14 respuestas certificadas.

Se corrigieron bloqueos de integración originados al añadir las FAQ:

1. La guía `privacidad-y-exportacion-de-datos` había llegado a
   **10 FAQ**, por encima del límite de 4–7 del test. Se dividió
   en esa guía con **6 FAQ** y la nueva
   `privacidad-y-seguridad` con **4**, con fuente y pasos
   públicos explícitos. Las cuatro regresiones #908, #915,
   #917, #920 se cambiaron al slug correcto.
2. El inventario del gate de certificación y del crawler
   todavía exigía **61** guías después de crear contratos
   y la nueva guía de seguridad. Se actualizó el gate,
   el crawler HTTP y sus tests al inventario exacto **63**,
   con verificación de URLs únicas.
3. La prueba del estado de certificación seguía exigiendo
   **7** trazas cuando actualmente hay **32**. Se actualizó
   la expectativa y se conservaron todos los bloqueos
   de aprobación y producción.
4. La lista de 87 pares pregunta/fuente incorrectos
   se conserva. En la pregunta **#221** la cita
   `editar-perfil` continúa prohibida, pero no
   se bloquea por principio una nueva respuesta
   de `administrar-contratos-laborales`.
   Se corrigieron el test y la auditoría para bloquear
   *exactamente el par incorrecto* y nunca declarar
   que una fuente nueva es correcta sin revisión.

**Ejecución reproducible pendiente con un checkout de la rama:**

```bash
node --experimental-strip-types --test tests/nara-block21-faq-alignment.test.mjs tests/nara-customer-certification-status.test.mjs tests/nara-known-mismatched-sources.test.mjs tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-public-live-guide-crawl.test.mjs tests/nara-customer-certification-gate.test.mjs
node --experimental-strip-types scripts/nara-customer-question-coverage.mjs
```

El segundo comando usa las 1,000 preguntas y escribe la cobertura
de recuperación actualizada en
`.cache/nara-customer-question-coverage.json`, junto a CSV
de revisión. **No se ejecutó**: no había checkout de este
repositorio privado en el entorno Node disponible, ni un
workflow reportado en el SHA del PR. No atribuir nuevos
conteos de respuestas recuperadas sin ese artefacto.
El snapshot previo **32/968** se mantiene marcado como
histórico, no como medición del código actual.

Todos los flujos de inspección de P0 siguen
**sin 2 revisores**, sin pruebas autenticadas de roles/tenants,
sin HTTP publicado y sin verificación de seguridad de
infraestructura. La certificación formal continúa **0/1,000**
y `readyForProduction=false`; no se habilitan
respuestas automáticamente, ni merge, despliegue,
SQL remoto, Stripe Live o gastos.

## Bloque 22 — medición de recuperación instrumentada, todavía sin ejecución

Se preparó una **comparación real y reproducible** de las 1,000
preguntas, pero no se pudo ejecutar el motor Nara en un checkout privado
de esta sesión. Los resultados de recuperación actuales siguen en
estado **desconocido**; los conteos **32 candidatas y 968 abstenciones**
pertenecen al snapshot histórico del 16 de noviembre.

**Trabajo incorporado (solo rama draft PR #722):**

- Nuevo módulo
  `scripts/lib/nara-customer-coverage-delta.mjs`:
  contrasta, por ID/orden/categoría, 1,000 preguntas, el
  `customer-1000-triage-20261116.json` histórico y los
  **resultados de una ejecución auténtica de**
  `siteAnswerTrained`. Produce la matriz de
  recuperaciones nuevas, respuestas perdidas, citas
  preservadas y abstenciones continuadas. Falla
  si hay IDs duplicados, preguntas alteradas o
  cambios de baseline no autorizados.
- El runner existente
  `scripts/nara-customer-question-coverage.mjs`
  crea, además de sus reportes originales,
  `.cache/nara-customer-question-coverage-delta.json`
  con modo de archivo **0600**. Para las 14
  preguntas que coinciden exactamente con FAQ,
  exige guía esperada, texto completo, cita
  literalmente presente y ausencia del par
  de fuente equivocada. Los reportes no afirman
  revisión humana ni publicación pública.
- Prueba
  `tests/nara-customer-coverage-delta.test.mjs`
  con 5 escenarios sintéticos:
  incrementos, fuente errónea, cita curada
  incorrecta, integridad defectuosa,
  e intento de alterar el baseline.
  **Escrita, NO EJECUTADA en Node.**
- Prueba
  `tests/nara-block22-real-faq-retrieval.test.mjs`
  que invoca el motor real sobre las 14
  FAQ del banco, exige el fragmento completo
  de la guía esperada, cita literal y
  bloqueo de citas rechazadas.
  **Escrita, NO EJECUTADA en Node.**
- Se añadieron
  `lib/nara/unverified-security-claims.mjs`,
  una protección de alcance **exacto**
  incorporada al motor en
  `lib/nara/site-retrieval-v2.mjs`, y
  `tests/nara-unverified-security-claims.test.mjs`
  para **abstener** tres afirmaciones
  P0 sin prueba independiente: #904
  cifrado/transporte TLS real, #913
  aprobación específica de accesos de terceros
  y #914 respaldos/restauración probada.
  No se bloquean las consultas públicas generales
  de privacidad, y ninguna de las tres se
  considera demostrada, ni ausente, solo no probada.
  **Prueba escrita, NO EJECUTADA.**

**Comandos para el checkout de esta misma rama:**

```bash
node --experimental-strip-types --test \
  tests/nara-customer-coverage-delta.test.mjs \
  tests/nara-block22-real-faq-retrieval.test.mjs \
  tests/nara-unverified-security-claims.test.mjs \
  tests/nara-customer-certification-status.test.mjs \
  tests/nara-known-mismatched-sources.test.mjs \
  tests/nara-usage-guides.test.mjs \
  tests/nara-usage-guides-questions.test.mjs
node --experimental-strip-types scripts/nara-customer-question-coverage.mjs
```

El segundo comando produce el **único reporte de
nuevo conteo que podemos citar** del motor
actual. El script sale con código no cero
ante citas mal fundamentadas, las 3 garantías
P0 bloqueadas que rompan su política,
o cualquiera de las 14 FAQ que no se recuperen
con texto completo desde su guía adecuada.
No convertir el conteo automático en
respuestas factual o independientemente
correctas. Deben realizarse pruebas
autenticadas por rol/organización y
dos revisiones humanas antes de certificar.

**Bloque 22 — instrumentación y defensas
persistidas; ejecución Node / 1,000 casos
PENDIENTE, 0/1,000 certificaciones.
NO GO.** Sin merge, despliegue, SQL
remoto, Stripe Live, gastos o publicación.
