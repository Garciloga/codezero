# Garciloga · Detroid · Frente 2 — autoría narrativa completa (lotes 01–08)

Fecha: 2026-10-26. PR integrador **#262** (`detroid`, DRAFT). Rama de autoría: `feat/detroid-chat-02-capitulos`.

**Estado editorial al 2026-10-27:** 24 capítulos con código (1 preexistente de sandbox + 23 candidatos nuevos no servidos), ocho etapas representadas, 349 nodos nuevos, 37,896 rutas estructurales auditadas en total. **La autoría está completa; la integración, las pruebas de Node/TypeScript y la certificación no.** Esta bitácora conserva los registros históricos de cada lote.

## Aislamiento y línea base

- HEAD de `detroid` al iniciar: `fd8be3ca651be71040e143ce688a525cc404cf45`.
- No se modificó `detroid`, `main`, producción, Stripe, Supabase, UI, API, motor ni políticas.
- El capítulo inicial `account-in-risk` (`lib/detroid/campaign.ts`) se mantuvo intacto.
- Los capítulos 2–4 son **candidatos ejecutables para el motor**, pero **NO están conectados** en `server.ts`: hoy solo el capítulo 1 está accesible bajo condiciones de sandbox.
- El estado global de Detroid se conserva en **27% de referencia**. No se suma desarrollo no integrado.
- No se otorgan competencias, certificados, acreditaciones ni nivel por finalizar rutas.

## Inventario editorial completo — ocho etapas, veinticuatro capítulos

| Nº | Etapa | Capítulo | Estado real |
| --- | --- | --- | --- |
| 01 | Comprender | Objetivos y actores | Preexistente, ejecutable en sandbox |
| 02 | Comprender | Preguntar antes de actuar | Código candidato no conectado |
| 03 | Comprender | Contrastar información | Código candidato no conectado |
| 04 | Diagnosticar | Síntomas y causas | Código candidato no conectado |
| 05 | Diagnosticar | Hipótesis alternativas | Código candidato no conectado (lote 02) |
| 06 | Diagnosticar | Comprobar el diagnóstico | Código candidato no conectado (lote 02) |
| 07 | Priorizar | Impacto y urgencia | Código candidato no conectado (lote 02) |
| 08 | Priorizar | Capacidad y compromisos | Código candidato no conectado (lote 03) |
| 09 | Priorizar | Plan defendible | Código candidato no conectado (lote 03) |
| 10 | Ejecutar | Preparar la solución | Código candidato no conectado (lote 03) |
| 11 | Ejecutar | Entregar con calidad | Código candidato no conectado (lote 04) |
| 12 | Ejecutar | Verificar resultados | Código candidato no conectado (lote 04) |
| 13 | Coordinar | Dependencias | Código candidato no conectado (lote 04) |
| 14 | Coordinar | Negociar alcance | Código candidato no conectado (lote 05) |
| 15 | Coordinar | Comunicar acuerdos | Código candidato no conectado (lote 05) |
| 16 | Afrontar consecuencias | Identificar impactos | Código candidato no conectado (lote 05) |
| 17 | Afrontar consecuencias | Recuperar la situación | Código candidato no conectado (lote 06) |
| 18 | Afrontar consecuencias | Cambiar el proceso | Código candidato no conectado (lote 06) |
| 19 | Explorar puestos | Intereses y evidencia | Código candidato no conectado (lote 06) |
| 20 | Explorar puestos | Caso puente | Código candidato no conectado (lote 07) |
| 21 | Explorar puestos | Revisar la exploración | Código candidato no conectado (lote 07) |
| 22 | Integrar y demostrar | Proyecto integrador | Código candidato no conectado (lote 07) |
| 23 | Integrar y demostrar | Caso nuevo | Código candidato no conectado (lote 08) |
| 24 | Integrar y demostrar | Plan de desarrollo | Código candidato no conectado (lote 08) |

## Lote 01: archivos reales

- `lib/detroid/scenarios/types.ts`: contrato de dossier **editorial** y vínculo conceptual a las claves canónicas `CompetencyKey`.
- `lib/detroid/scenarios/chapter-02.ts`: `detroid-ch02-discovery`, Customer Success; empresa ficticia Aster Fabricación. Renegociación de alcance y adopción.
- `lib/detroid/scenarios/chapter-03.ts`: `detroid-ch03-evidence`, análisis de información y causalidad; empresa ficticia Puerto Nexo. Indicadores con denominadores incompatibles, sesgos y tormenta como factor de confusión.
- `lib/detroid/scenarios/chapter-04.ts`: `detroid-ch04-root-causes`, liderazgo de operaciones; empresa ficticia Lumen Salud. Reaperturas, capacidad e incentivos.
- `lib/detroid/scenarios/index.ts`: registro de escenarios candidatos, y proyección de estado para 24 capítulos sin activar productos.
- `lib/detroid/scenarios/editorial.ts`: importaciones de metadatos restringidas a editores; **no importar en API/clientes**.
- `tests/detroid-scenarios-batch-01.test.mjs`: 17 casos automáticos escritos para el motor existente.

Los tres escenarios declaran `Scenario` del motor actual (identificador/versionado, estado inicial, nodos, `Choice`, `delta`, `later`). Los dossiers editoriales describen rol, competencias objetivo, empresa, actores y restricciones, información conocida/desconocida, justificación de cada nodo, consecuencias, revisión y límites. No se han creado 20 capítulos vacíos.

## Resultados de auditoría estructural de autoría (NO son QA del repositorio)

| Capítulo | Nodos | Rutas hasta terminal | Decisiones por ruta | Finales | Revisión |
| --- | ---: | ---: | --- | ---: | --- |
| 02 | 10 | 132 | 5–7 | 2 | Memo de renovación y comprobación |
| 03 | 11 | 192 | 6–7 | 2 | Nota metodológica y atribución |
| 04 | 12 | 216 | 6–7 | 2 | Plan de causa raíz y trazabilidad |

Se inspeccionaron durante la autoría unicidad de nodos, ausencia de ciclos, accesibilidad de nodos, existencia de finales, resolución prevista de efectos diferidos, referencias de los dossiers y claves de métricas. Se trata de comprobación estructural propia de generación, **no de ejecutar `validateScenario`, `replay`, TypeScript, tests de Node ni QA de integración**.

## Registro causal de decisiones y consecuencias

Las métricas son **del caso ficticio**, no competencias personales ni una calificación laboral. Ejemplos con magnitudes exactas declaradas en los archivos:

| Capítulo / nodo / opción | Cambio inmediato | Efecto diferido previsto | Tensión que representa |
| --- | --- | --- | --- |
| 02 `handoff/announce` | confianza +7, riesgo +9 | al llegar a `incident`: confianza -13, capacidad -8 | Promesa apresurada vs capacidad real |
| 02 `proposal/pilot` | presupuesto -9, capacidad -7, riesgo -4 | en `verification`: evidencia +9, confianza +4 | Piloto medible vs plazo de renovación |
| 03 `signal/patch` | confianza +6, riesgo +10 | en `audit`: confianza -14, riesgo +7 | Elegir el KPI cómodo vs transparencia |
| 03 `tradeoff/routes` | presupuesto -13, capacidad -7, evidencia +4 | en `audit`: evidencia +14, riesgo -4 | Experimento limitado vs despliegue masivo |
| 04 `alarm/surge` | capacidad +8, confianza -7, riesgo +10 | en `setback`: capacidad -19, confianza -9, riesgo +11 | Horas extra vs fatiga y reaperturas |
| 04 `negotiation/staged` | presupuesto -14, capacidad -9, confianza +5, riesgo -3 | en `audit`: evidencia +12, confianza +4 | Control de riesgo vs tiempo y coste |

Las consecuencias diferidas utilizan el `Effect.at` existente; no se ha implementado un motor de condiciones narrativas o IA. Las decisiones, los finales y los costes son interpretaciones del caso, **sin respuesta universal correcta**. El participante debe justificar razones y grado de confianza en el contrato `Command`, y un humano debe revisar entregables para considerar evidencia.

## Pruebas escritas y estado verificable

Archivo: `tests/detroid-scenarios-batch-01.test.mjs` (17 tests).

- Inventario exacto (8 × 3), conservación del caso 1, 3 candidatos y 20 capítulos aún solo editoriales.
- Por cada capítulo: `validateScenario`, enumeración exhaustiva de rutas por `replay`, efectos resueltos, métricas finitas y rutas reproducibles.
- Idempotencia con `decide` y rechazo de solicitudes alteradas o saltos ilegales.
- Vista segura `learnerView`: solo nodo actual/opciones visibles, nunca futuros títulos/dossiers/deltas.
- Integridad de referencias, notas por cada nodo, actores, incertidumbres y criterios humanos.
- Casos negativos: ciclos, nodos huérfanos y métricas inválidas.

**Estado de ejecución al registrar el lote: NOT RUN**; no hay contexto de runner del repositorio operativo confirmado. No se atribuyen tests anteriores del PR a estos capítulos. Se deben ejecutar:

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs
npm run typecheck
node --test tests/detroid-engine.test.mjs tests/detroid-scenarios-batch-01.test.mjs
```

Registrar PASS/FAIL/BLOCKED con SHA del commit exacto tras ejecución; no llamar a este lote certificado.

## Idiomas, accesibilidad y revisión

- Todo el contenido nuevo está escrito realmente en **español (es)**.
- **EN/PT/FR: pendientes**, declarados como `missingLocales`; no se marcaron traducciones ficticias.
- La interfaz reutiliza el contrato actual de `learnerView`, que no transmite nodos futuros. Las pruebas de accesibilidad visual/teclado del reproductor se mantienen **pendientes de integración**, no se realizan en este frente.
- Se requiere revisión humana de entregables y criterios; no se crean mapas de evidencia académica ni inserciones automáticas.
- `COMPETENCIES` canónicas se referencian solo por claves tipadas. No se duplican definiciones de puesto o taxonomía.

## Solicitudes y dependencias para otros frentes

1. **Integrador / API:** añadir registro de escenarios autorizado, versionado y permisos por contexto, aislamiento multiempresa, flag sandbox y selección explícita; nunca publicar candidatos directamente.
2. **Frente 1 (motor):** no bloquea este lote. Para fases posteriores se solicita evaluar interfaz opcional de *investigaciones con coste*, *diálogos de actores por etapa*, *visibilidad condicionada a evidencias consultadas* y *consecuencias con condiciones del historial*, sin romper DAG, `Command` ni determinismo. Actualmente solo existen `Scene.title`, opciones, métricas y `Effect.at`; los dossiers editoriales **no son información desbloqueada en runtime**.
3. **Integrador / academia:** traducir materiales validados por editores, aprobar correspondencia a rúbricas, revisar diversidad de casos y autorización antes de observar evidencias; prohibido conceder nivel por completar un escenario.
4. **Frente UI/móvil:** consumir únicamente `learnerView` autorizado, no `editorial.ts`. Revisar legibilidad, teclado, contraste, tamaños móviles y privacidad de decisiones.
5. **QA/integración:** ejecutar pruebas, typecheck, evaluación humana de coherencia, pruebas de acceso y aislamiento; cualquier fallo bloqueante deberá corregirse en rama propia antes de fusionar.
6. **Integrador de PR #262:** reconciliar los archivos y llevar solo contenido aprobado. Ningún merge, deploy ni cambio en `detroid` fue autorizado para este frente.

## Commits separados

- Contrato editorial: `b796c6dafe3eaf5efd8193a5de420305b25353b0`
- Capítulo 02: `70554a37bbd69c69723d59a56391a24150ad443d`
- Capítulo 03: `73b7e11f20e4989b6584ab5319379ddb2bdf3b33`
- Capítulo 04: `e45e6476e39ad70303a73a8217df3e83c7115b88`
- Registro inventario: `0beb1d27d97ea08ba793e9636278ccab93075889`
- Dossiers editoriales: `33c72381e24eda3329ab8a7421c4f9c794e56d6d`
- Pruebas: `ba2314d85f90de393eadb5d4e0dc7b6ab548625b`

## Próximo lote al recibir CONTINÚA

Capítulos **05 Hipótesis alternativas**, **06 Comprobar el diagnóstico** y **07 Impacto y urgencia**, bajo la misma rama; primero comprobar HEAD, contratos, no superposición y estado de pruebas pendientes. El siguiente lote será de hasta tres capítulos completos, no scaffolds vacíos.

---

## Lote 02 — capítulos 05, 06, 07 (continuación del Frente 2)

Inicio sobre la rama exclusiva `feat/detroid-chat-02-capitulos`, con HEAD de lote 01
`348bb6edd928e073f93b2cd418a83d51281c60b1`. El PR principal #262
continúa `DRAFT` con HEAD `fd8be3ca651be71040e143ce688a525cc404cf45`
al inicio de este lote. No se tocó el motor, API, interfaz, main, detroid ni producción.

### Entregas por capítulo

| Capítulo | Archivo | Puesto objetivo y empresa ficticia | Nodos | Rutas estructurales | Finales | Profundidad |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 05 · Hipótesis alternativas | `lib/detroid/scenarios/chapter-05.ts` | Project Manager / Bruma Energía | 13 | 396 | 2 | 7–8 elecciones |
| 06 · Comprobar el diagnóstico | `lib/detroid/scenarios/chapter-06.ts` | Líder de producto / Cauce Digital | 13 | 408 | 2 | 7–8 elecciones |
| 07 · Impacto y urgencia | `lib/detroid/scenarios/chapter-07.ts` | Gerente de operaciones / Litoral Frío | 13 | 360 | 2 | 7–8 elecciones |
| **TOTAL LOTE 02** | Tres escenarios reales | Tres contextos simulados distintos | **39** | **1,164** | **6** | Sin capítulos vacíos |

**Todas las cifras de rutas son enumeración determinista de la estructura, no tests de la
suite Node aprobados.** Los nodos avanzan sin ciclos, cada ruta alcanza terminal
y los efectos diferidos están dirigidos a nodos futuros comunes. El contador de
ruta no representa usuarios únicos, evaluación validada ni horas de aprendizaje.

- Capítulo 05: diferenciar sesgo de reporte, defecto de lote, clima y error de instalación;
  mantener hipótesis rivales, evidencias que las refutan, atribuciones prudentes y
  negociación con proveedor, Taller y Comercial.
- Capítulo 06: diseñar y defender comprobación del abandono de activación con estratos,
  consentimiento, interferencia SSO, comparación por empresa, pérdidas de muestra y
  limitaciones de causalidad. El supuesto resultado sintético no equivale a ensayo real.
- Capítulo 07: priorizar incidente de cadena de frío, clientes, personal y presupuesto.
  Todo inventario no verificado permanece retenido; las variantes no permiten liberar
  producto sin aprobación de Calidad. La crisis produce repercusiones diferidas.

### Diario causal: decisiones y compromisos

| Capítulo / camino | Consecuencia inmediata | Efecto diferido y lugar |
| --- | --- | --- |
| 05 `alert/blame` | confianza +4, presupuesto -11, riesgo +8 | `challenge`: confianza -13 y riesgo +9 |
| 05 `intervention/replace` | presupuesto -22, confianza +7, riesgo -5 | `review`: presupuesto -8, evidencia +3 |
| 05 `intervention/train` | presupuesto -9, capacidad -11, riesgo +3 | `review`: evidencia +8, capacidad -3 |
| 06 `dropoff/incentive` | presupuesto -14, confianza +4, riesgo +8 | `readout`: presupuesto -7, evidencia -5, riesgo +5 |
| 06 `design/cluster` | presupuesto -16, capacidad -10, evidencia +14 | `readout`: evidencia +12, presupuesto -5 |
| 06 `design/historical` | presupuesto -5, capacidad -4, riesgo +8 | `readout`: evidencia +2, riesgo +6 |
| 07 `portfolio/inspect` | presupuesto -16, capacidad -12, evidencia +12 | `followup`: evidencia +9, confianza +4 |
| 07 `portfolio/external` | presupuesto -26, capacidad -6, confianza +7 | `followup`: presupuesto -8, riesgo +2 |
| 07 `portfolio/freeze` | presupuesto -9, capacidad +6, confianza -6 | `followup`: confianza -5, evidencia +6 |

**Nota de diseño:** efectos numéricos son magnitudes ficticias y no probabilidades,
puntuaciones del alumno ni datos financieros reales. Se requieren razones explícitas,
confianza declarada y revisión humana de entregables; no se atribuye superioridad
personal a una elección por una sola métrica.

### Inventario y registro modular

- `lib/detroid/scenarios/index.ts`: añade `DETROID_BATCH_02_SCENARIOS`,
  conserva `DETROID_BATCH_01_SCENARIOS` y `FIRST_CHAPTER`,
  y presenta 1 capítulo de sandbox, **6 candidatos no conectados** y 17
  capítulos editoriales pendientes.
- `lib/detroid/scenarios/editorial.ts`: añade
  `DETROID_BATCH_02_EDITORIAL`. Contiene actores, incertidumbres,
  criterios y riesgos narrativos que **no** deben importarse en cliente/API.
- Tres dossiers `ChapterEditorial` incluyen claves canónicas de competencias.
  No se importan mapas de evidencia, perfiles evaluados ni certificaciones.
- Idioma nuevo real: **ES**; traducciones **EN/PT/FR pendientes**.
- `tests/detroid-scenarios-batch-01.test.mjs`: se actualizaron solo las tres
  expectativas del inventario de 4 a 7 capítulos con código. Las pruebas del
  lote 01 conservan sus tres escenarios y aserciones de ejecución.
- `tests/detroid-scenarios-batch-02.test.mjs`: **21 tests escritos**, cubren
  las 1,164 rutas con replay, nodos alcanzables, determinismo, idempotencia,
  efectos diferidos únicos y resueltos, filtros de la vista del participante,
  referencias editoriales, múltiples finales, errores de autoría y ausencia de
  resultados de certificación.

### Estado de pruebas y comandos para QA

**QA de repositorio: NOT RUN / pendiente de ejecutar en entorno con dependencias.**
Los archivos de tests existen, pero no se afirma PASS de Node, typecheck o build,
ni se reutiliza evidencia de la rama principal para el nuevo lote.

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs tests/detroid-scenarios-batch-02.test.mjs
node --test tests/detroid-engine.test.mjs
npm run typecheck
```

Evidencias que deberá completar el integrador: logs, SHA exacto, resultado PASS/FAIL,
consulta de accesos, integración con servicio autorizado, mobile y legibilidad; los
escenarios *no están activados* por actualizar el índice local.

### Solicitudes al integrador y frentes colindantes

1. **Integrador (Frente 6):** reconciliar escenarios/catálogo de sólo lectura,
   registrar permisos, versiones, tenant y política por capítulo antes de habilitar
   acceso; proteger finales futuros, metadata editorial y decisiones.
2. **Motor (Frente 1):** la interfaz actual sólo permite elecciones y títulos de nodo,
   sin acciones independientes para interrogar actores, comparar fuentes, usar
   instrumentos, probabilidades/condiciones explícitas o cambiar recursos en base
   a umbrales. Se solicita contrato **opcional y determinista** para esos eventos,
   sin editar `engine.ts` desde este frente.
3. **Competencias (Frente 3):** cualquier mapeo de nodos a competencia requiere
   rúbrica, permisos, revisión y diversidad; las métricas narrativas no constituyen
   nivel validado ni certificación.
4. **Experiencia (Frente 5):** ofrecer información y preguntas por etapa con textos
   localizados, teclado, modo claro/oscuro y opciones móviles. No mostrar
   el dossier completo durante una ejecución.
5. **Contenido editorial:** revisión de sesgos y escenarios de seguridad; comprobar
   viabilidad narrativa y traducción humana real ES→EN/PT/FR.
6. **QA:** no afirmar que las pruebas se ejecutaron hasta disponer de logs reales.

### Commits del lote 02 (separados por cambio)

- Capítulo 05: `b7ac3af67f51b05e00513a627ba5eebf51f4ace7`
- Capítulo 06: `0ab7f21e02f816ca00e81068b3dde3bc816ff050`
- Capítulo 07: `63ba6470176a178f622c0f9157c2200d3ca77f37`
- Registro de nuevos escenarios: `23dc2d405ca1ba78fc3a1d4a185d27bcfd759528`
- Registro editorial: `503c41ae6b393fa1e07de91901e6f0bc0ab6e36b`
- Ajuste de inventario para regresión lote 01: `5fa30fbe5cfe7267889e00bdeaa280a34656dae3`
- Suite nueva: `31eaf6db0bb71e61e56f63732d3afa9247d132c9`

**Siguiente ciclo bajo CONTINÚA:** capítulos 08 `Capacidad y compromisos`,
09 `Plan defendible` y 10 `Preparar la solución`. Mantener cambios únicamente
en esta rama, lotes de máximo tres capítulos completos y QA verificable.

### Avance

La referencia global de Detroid continúa en **27%**, sin incremento: el lote no
está integrado, probado en el repositorio ni desplegado. En este frente hay
**6/23 capítulos nuevos codificados** (2–7), con **17/23 aún no implementados**.
El capítulo 1 preexistente se conserva. El porcentaje de capítulos escritos no
equivale al avance global ni al porcentaje de producto liberado.

---

## Lote 03 — capítulos 08, 09 y 10 · Fecha de continuación: 2026-10-26

**Rama exclusiva:** `feat/detroid-chat-02-capitulos`, tomada del HEAD de lote 02
`983444747fa9b4f13b05db13cffaca197168b361`. La rama base del PR #262
(`detroid`) sigue en DRAFT con SHA
`fd8be3ca651be71040e143ce688a525cc404cf45` al revisar. No se cambió
`detroid`, `main`, motor, API, frontend, base remota, Stripe ni producción.

### Contenido ejecutable creado (contrato `Scenario` existente)

| Nº / título | Archivo y empresa ficticia | Puesto / foco | Nodos | Rutas estructurales | Decisiones por ruta | Finales |
| --- | --- | --- | ---: | ---: | --- | ---: |
| 08 Capacidad y compromisos | `chapter-08.ts` · Nébula Servicios | Project Manager; planificación de especialistas, turnos, habilidades y compromisos multi-cliente | 16 | 396 | 6–8 | 2 |
| 09 Plan defendible | `chapter-09.ts` · Orbe Comercio | Project Manager; plan comercial/operativo con alternativas, riesgo, privacidad, costo y revisión | 15 | 1,008 | 7–11 | 2 |
| 10 Preparar la solución | `chapter-10.ts` · Selva Campus | Project Manager; readiness SaaS, datos ambiguos, acceso, rollout, rollback y bloqueo de QA | 16 | 896 | 8–11 | 2 |
| **Total lote 03** | Tres escenarios distintos | Diferente nivel de exigencia por etapa | **47** | **2,300** | Recorridos ramificados | **6** |

**Resultados:** auditoría estructural fuera del repositorio sobre el código recuperado de GitHub
(mismo grafo y operaciones declaradas del motor): 2,300/2,300 rutas terminan
en nodos válidos; 0 consecuencias diferidas pendientes al cierre, 0
referencias rotas, 0 ciclos, 0 efectos duplicados, 0 métricas no finitas y 0
títulos de escenas futuras detectados en las proyecciones auditadas. No se ha
ejecutado todavía el proceso `node --test` ni `npm run typecheck`.
Este resultado **NO equivale a CI, E2E ni QA certificado**.

### Profundidad y causalidad

Los casos usan el motor determinista inalterado (`lib/detroid/engine.ts`):
`Scene` + `Choice`, cambios inmediatos `delta`, efectos `later`
aplicados al llegar al nodo autorizado; razones/confianza/ayuda quedan en
`Command` del motor. El dossier `ChapterEditorial` describe antecedentes,
personajes, incertidumbre, competencias objetivo, alternativas y revisión
humana; **no se serializa al alumno ni se considera rúbrica automatizada**.

Casos representativos:

| Caso y decisión | Cambio inmediato en métricas del caso | Cambio diferido |
| --- | --- | --- |
| 08 `backlog/all-dates` (confirmar tres fechas sin calcular capacidad) | confianza +6, riesgo +11 | `incident`: capacidad -16, confianza -11, riesgo +12 |
| 08 `finance/buy` (apoyo autorizado a formación) | presupuesto -15, capacidad +7, confianza +3, riesgo +3 | `audit`: presupuesto -5, evidencia +6 |
| 08 `allocation/balanced` (asignación con colchón) | capacidad -12, presupuesto -11, confianza +6, riesgo -6 | `audit`: confianza +5, evidencia +9 |
| 09 `mandate/quick-budget` (gasto temprano) | presupuesto -12, confianza +5, riesgo +9 | `challenge`: presupuesto -8, confianza -12, riesgo +9 |
| 09 `pilot/classification` (piloto de clasificación con aprobaciones) | presupuesto -23, capacidad -9, evidencia +10, riesgo +4 | `review`: presupuesto -8, evidencia +12 |
| 10 `kickoff/rush` (fecha prematura) | capacidad +6, confianza +5, riesgo +11 | `failure`: confianza -12, capacidad -11, riesgo +12 |

`budget`, `capacity`, `trust`, `risk`, `evidence` son recursos
**sintéticos**, no importes reales ni señales validadas de competencias. Un
resultado favorable en una ruta **no asigna una puntuación al participante**.
No se crea ni se otorga certificación ni ascenso.

**Salvaguardas narrativas del capítulo 10:** ningún camino permite mostrar
datos personales de otro tenant, liberar exportaciones no autorizadas, saltarse
QA o activar producción. Los dos finales son dossier de readiness sujeto a
autorización y prototipo aislado con bloqueos. La prueba de acceso cruzado
real es dependencia del integrador; **el relato no sustituye un control RLS**.

### Modificaciones modulares y coexistencia con lotes anteriores

- `lib/detroid/scenarios/chapter-08.ts`, `chapter-09.ts`, `chapter-10.ts`:
  cada uno contiene escenario y dossier editorial completos en español.
- `lib/detroid/scenarios/index.ts`: declara `DETROID_BATCH_03_SCENARIOS`
  y añade candidatos al registro solo para el lector editorial; el servicio
  no ha sido alterado. Inventario nuevo: **1 capítulo inicial**, **9 candidatos**
  y **14 pendientes editoriales**.
- `lib/detroid/scenarios/editorial.ts`: declara
  `DETROID_BATCH_03_EDITORIAL`. Prohibido importarlo desde API/UI.
- `tests/detroid-scenarios-batch-01.test.mjs` y
  `tests/detroid-scenarios-batch-02.test.mjs`: actualizadas únicamente
  las expectativas del inventario a 9 candidatos y 14 restantes; los
  casos anteriores siguen presentes.
- `tests/detroid-scenarios-batch-03.test.mjs`: **20 pruebas Node
  escritas** (2 de catálogo/invariantes + 6 por capítulo). Abarcan
  enumeración exhaustiva, resultados deterministas, idempotencia, cambios
  diferidos únicos, rutas terminables, protección de vistas,
  metadatos editoriales y rechazo de nodos huérfanos, ciclos,
  efectos inválidos y métricas ajenas.

**Idiomas:** ES escrito por completo en los nuevos escenarios. EN, PT, FR
se registran como *missingLocales* pendientes, no se declara traducción.

### Comandos de QA pendientes de ejecución en entorno real

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs \
  tests/detroid-scenarios-batch-02.test.mjs \
  tests/detroid-scenarios-batch-03.test.mjs \
  tests/detroid-engine.test.mjs
npm run typecheck
```

**NOT RUN / bloqueo de entorno:** las pruebas reales con Node y TypeScript
no se ejecutaron: no hay una copia instalable del repositorio en el entorno
de trabajo y el acceso directo a GitHub desde ese entorno no tiene
resolución DNS. El conector de GitHub sí permite comprobar archivos,
commits y estado de rama. No confundir la auditoría del grafo en memoria
con una ejecución certificada del motor ni atribuir PASS a los tests
que están escritos.

### Dependencias al integrador y a frentes colindantes

1. **Frente 6:** incorporar catálogo/cargador explícito por ID+versión
   con autorización del servidor, reglas tenant, permisos por puesto,
   publicación editorial y política de campaña. Sin activar público hasta
   certificarlo.
2. **Frente 1:** valorar contrato opcional para investigación activa,
   desbloqueo de información por interacción y condiciones sobre
   historial de decisiones, preservando DAG, replay e idempotencia.
   Ningún archivo del motor fue editado por este frente.
3. **Frente 3:** mapear después los criterios de revisión a evidencias
   provisionales con rúbricas versionadas y revisión humana, no inferir
   nivel por métrica sintética.
4. **Frente 5:** navegación y accesibilidad teclado/móvil, diálogos por
   etapa y traducciones reales. La vista solo debe recibir proyección
   autorizada de nodo actual.
5. **QA:** ejecutar Node, TypeScript, regresión de los 3 lotes, revisión
   humana de coherencia, seguridad de acceso y evaluación de textos.

### Commits del lote 03

- Capítulo 08: `67c43f167e214605a109a2b9d94a5fef47cf0c55`
- Capítulo 09: `43f867692e9741b499cac883fd515773017e2225`
- Capítulo 10: `7c95d0a84a8739041afb5d94b4b6dfe9345c1991`
- Registro de escenarios: `cc0a89e2b3aa2125c175b53347af263922a87021`
- Registro editorial: `2d10015f8e50f8d4caeb990709938b0fe767014c`
- Ajuste de inventario en test lote 01: `665ccac21b352c272a39bc0ff93f6219f8fb3188`
- Ajuste de inventario en test lote 02: `d8d52672a39c793baaf4ffe61d7eca71cb49867a`
- Pruebas nuevas del lote 03: `33aaecc6a952f5ca37be377251f6e0065aa4ec42`

### Avance

**Frente narrativo:** 9 de los 23 capítulos nuevos codificados,
**14 aún pendientes** (capítulos 11–24). El capítulo 1 preexistente
no fue modificado. Los nueve no están todavía servidos al usuario final.
**Detroid global: 27% base de referencia, sin sumar porcentaje**
hasta integración, pruebas, QA, aprobación y despliegue verificados.

**Siguiente CONTINÚA:** lote 04, capítulos 11 «Entregar con calidad»,
12 «Verificar resultados» y 13 «Dependencias». Máximo tres capítulos
completos por ciclo, respetando la misma rama y los archivos asignados.

---

## Lote 04 · Capítulos 11–13 — 26 octubre 2026

**Rama:** `feat/detroid-chat-02-capitulos`. HEAD antes de este ciclo:
`da23bf41c1801f9cfb715812fad045c7fdcf31d1`. SHA base original de `detroid`:
`fd8be3ca651be71040e143ce688a525cc404cf45`.
PR #262 sigue abierto en estado DRAFT. Ningún cambio en `main`, `detroid`,
API, motor, interfaces de otros frentes, Stripe, Supabase remoto ni producción.

### Entrega de contenido

| Capítulo | Empresa ficticia / puesto | Archivo | Nodos | Rutas estructurales | Decisiones por ruta | Finales |
| --- | --- | --- | ---: | ---: | --- | ---: |
| 11. Entregar con calidad | Ámbar Retail · gerencia de entrega tecnológica B2B | `lib/detroid/scenarios/chapter-11.ts` | 15 | 960 | 8–10 | 2 |
| 12. Verificar resultados | Mirador Formación · valor y resultados de aprendizaje | `lib/detroid/scenarios/chapter-12.ts` | 15 | 848 | 7–10 | 2 |
| 13. Dependencias | Senda Industrial · coordinación de proyectos multiactor | `lib/detroid/scenarios/chapter-13.ts` | 16 | 1,872 | 8–12 | 2 |
| **Total** | Tres contextos diferentes | Tres escenarios y dossiers completos | **46** | **3,680** | Ramificaciones profundas | **6** |

Estos son candidatos ejecutables según el contrato tipado `Scenario` existente; no están cargados
por el servidor ni sirven contenido al usuario real. El capítulo 1 permanece intacto.

**Capítulo 11:** entrega de un piloto con datos de inventario inconsistentes; criterios
de aceptación medibles, defectos duplicados por reintento, revisión de permisos,
tratamiento de registros ambiguos, alternativas de entrega parcial, QA y recuperación.
Ninguna ruta permite editar saldos sin autorización ni declara aceptación real.

**Capítulo 12:** investigación de una aparente reducción del 22% en tickets tras
capacitación. Introduce cohortes no equivalentes, cambios de denominador,
mentoría externa, observación humana, sesgo de selección y costo total.
Separa satisfacción, reducción de volumen, capacidad demostrada, evidencia
independiente y atribución de efectos; nunca asigna competencias automáticamente.

**Capítulo 13:** dependencia de Ingeniería, Seguridad, Compras, Sistemas y
Operaciones para una línea industrial; grafo de dependencias, versiones de
firmware, contratos de interfaz, personas clave compartidas, aprobaciones y
trazabilidad de traspasos. Mantiene bloqueada la conexión a producción
sin validación explícita, incluso en finales favorables.

### Registro causal de decisiones seleccionadas

| Escenario / transición | Cambio inmediato ficticio | Efecto diferido ficticio |
| --- | --- | --- |
| 11 `delivery/announce` | confianza +7, capacidad +4, riesgo +12 | `reconciliation`: confianza -15, capacidad -10, riesgo +12 |
| 11 `plan/root-fix` | capacidad -13, presupuesto -14, evidencia +14, riesgo -7 | `reconciliation`: evidencia +11, confianza +5 |
| 11 `plan/read-only` | capacidad -7, presupuesto -6, confianza -5, riesgo -5 | `reconciliation`: evidencia +7, capacidad -3 |
| 12 `headline/claim` | confianza +7, riesgo +12 | `review`: confianza -15, evidencia -7, riesgo +10 |
| 12 `instrument/new-case` | capacidad -10, presupuesto -9, evidencia +14, riesgo -5 | `readout`: evidencia +11, confianza +4 |
| 12 `instrument/repeat` | capacidad -5, presupuesto -3, evidencia +4, riesgo +6 | `readout`: evidencia +2, riesgo +6 |
| 13 `dependency-map/promise` | confianza +6, capacidad +4, riesgo +11 | `disruption`: capacidad -13, confianza -13, riesgo +10 |
| 13 `execution/verified` | capacidad -11, presupuesto -8, evidencia +12, riesgo -7 | `review`: evidencia +11, confianza +5 |
| 13 `execution/external` | presupuesto -22, capacidad +6, confianza +4, riesgo +2 | `review`: presupuesto -8, evidencia +10 |

Todas las métricas representan **recursos sintéticos de casos narrativos**,
no puntajes de alumnos ni evidencias laborales. Las decisiones necesitan
justificación escrita, confianza declarada y revisión humana de los
entregables. Completar una ruta **no** otorga niveles, certificaciones ni
recomendaciones laborales concluyentes.

### Auditoría estructural realizada sobre los archivos recuperados de GitHub

| Criterio | Capítulo 11 | Capítulo 12 | Capítulo 13 |
| --- | ---: | ---: | ---: |
| Rutas enumeradas hasta terminal | 960 | 848 | 1,872 |
| Finales distintos | 2 | 2 | 2 |
| Rutas con al menos un efecto diferido aplicado | 960 | 752 | 1,872 |
| Efectos pendientes al finalizar | 0 | 0 | 0 |
| Conflictos de claves causales o dobles aplicaciones | 0 | 0 | 0 |
| Títulos futuros detectados en proyección mínima del nodo actual | 0 | 0 | 0 |
| Métricas no finitas | 0 | 0 | 0 |

El conteo se calculó mediante un auditor estructural en memoria que
reproduce `delta`, `later` y destinos según los contratos revisados. Es
**evidencia de autoría**, no una corrida de `node --test` ni del entorno
de la aplicación. No se obtuvieron logs de CI de este lote.

### Archivos de registro, pruebas y compatibilidad

- `lib/detroid/scenarios/index.ts`: añade
  `DETROID_BATCH_04_SCENARIOS` y los tres escenarios al inventario tipado,
  sin activar rutas de servicio. Hay **1 capítulo original**, **12 candidatos
  nuevos sin conectar** y **11 editoriales pendientes**.
- `lib/detroid/scenarios/editorial.ts`: añade
  `DETROID_BATCH_04_EDITORIAL` para contenidos restringidos a autores;
  la interfaz del alumno no debe importar estos dossiers.
- `tests/detroid-scenarios-batch-01.test.mjs`,
  `batch-02.test.mjs` y `batch-03.test.mjs`: actualizaciones mínimas de
  aserciones globales del inventario para evitar falsos fallos por el avance
  de capítulos; los tests de los escenarios anteriores se conservan.
- `tests/detroid-scenarios-batch-04.test.mjs`: **21 tests escritos**
  (catálogo, seis pruebas por capítulo y dos invariantes transversales).
  Cobertura prevista: `validateScenario`, reproducción exhaustiva por
  `replay`, efectos diferidos causales, idempotencia, vistas seguras,
  editoriales y negativas de validación.

**Idiomas:** contenidos nuevos realmente en español. EN/PT/FR pendientes y
declarados explícitamente `missingLocales`; no se publican traducciones
automáticas ficticias.

**Estado de QA formal: NOT RUN.** El entorno local no ha podido resolver
`github.com` para clonar el repositorio; el conector permitió guardar y
leer el código directamente. Antes de integración, ejecutar y documentar
logs contra SHA exacto:

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs \
 tests/detroid-scenarios-batch-02.test.mjs \
 tests/detroid-scenarios-batch-03.test.mjs \
 tests/detroid-scenarios-batch-04.test.mjs \
 tests/detroid-engine.test.mjs
npm run typecheck
```

### Dependencias

1. Frente 6: reconciliar escenarios publicados, autorización servidor por
   contexto/tenant, versión y capítulo. Antes de hacerlos accesibles verificar
   control de ramas futuras y privacidad de metadatos.
2. Frente 1: interfaz opcional de entrevistas, acciones de investigación,
   desbloqueo condicionado de información y criterios de aceptación
   ejecutables; hoy el motor puro soporta elección, métrica y efecto diferido.
3. Frente 3: correlacionar decisiones con rúbricas versionadas, procedencia y
   diversidad de casos; conservar revisión humana y no conceder resultados
   por evento simulado.
4. Frente 5: integración web/Android, accesibilidad, estados de información
   consultada y traducciones verificadas; ningún dossier editorial en cliente.
5. QA: ejecutar pruebas Node y typecheck; revisar seguridad, coherencia
   narrativa y consecuencias de cada ruta con aprobación editorial.

### Commits separados, lote 04

- Capítulo 11: `05a3ab0f41bc5a88650b8e26f32c0144772090a7`
- Capítulo 12: `4dbf3b1f64b0948302e0aa96ae6b73caed5bdeee`
- Capítulo 13: `d87310a68d69b6e249b2f785bf94c8e321a6fd72`
- Registro de escenarios: `3749907d617eede93c0697b105de405dbfcb5f9c`
- Registro editorial: `9aacf38549ef49418b9fee9c8a2974cb2346e648`
- Reconciliación pruebas lotes 01/02/03:
  `261384be405c69c6b530f41af71d686060c846c5`,
  `881aa6eed3743c9ede5febede59876c5a05c9926`,
  `cb9f31dc66df74738a819e93544a0a995821ef4f`
- Suite nueva: `71faed1a39747d2c805f94c19dd8be2c6415335e`

**Frente narrativo:** 12 de 23 capítulos nuevos codificados, 11 pendientes
(del 14 al 24). No confundir este 52.2% de archivos de capítulo con avance
del producto integrado. **Detroid global: permanece 27%** hasta QA,
integración, despliegue y evidencia formal.

**Siguiente lote (al recibir CONTINÚA):** capítulo 14 «Negociar alcance»,
15 «Comunicar acuerdos» y 16 «Identificar impactos». No crear scaffolds
vacíos ni modificar otro frente.

---

## Lote 05 — capítulos 14 «Negociar alcance», 15 «Comunicar acuerdos» y 16 «Identificar impactos»

Fecha: 2026-10-27. Se continúa en la rama exclusiva
`feat/detroid-chat-02-capitulos`, sobre HEAD previo
`16842abd520cbb486c0c3ec3e7ae2469a9c77d61`.
La rama `detroid` del PR #262 está DRAFT, HEAD observado
`fd8be3ca651be71040e143ce688a525cc404cf45`.
No se modificó `main`, `detroid`, API, motor, UI, producción,
Stripe ni Supabase remoto.

### Entregables por escenario

| Capítulo | Contexto/rol de práctica | Archivo | Nodos | Rutas estructurales | Profundidad | Finales |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 14 Negociar alcance | Cobalto Operaciones: gerencia de proyectos y cambios contractuales | `chapter-14.ts` | 16 | 1,416 | 8–11 decisiones | 2 |
| 15 Comunicar acuerdos | Río Claro Salud: comunicación entre clínicas, TI y privacidad | `chapter-15.ts` | 16 | 2,136 | 8–12 decisiones | 2 |
| 16 Identificar impactos | Valle Norte Distribución: externalidades logísticas y grupos afectados | `chapter-16.ts` | 17 | 3,024 | 9–13 decisiones | 2 |
| **TOTAL** | Tres empresas y problemas empresariales ficticios distintos | 3 archivos y dossiers | **49** | **6,576** | Rutas no lineales | **6** |

Los escenarios usan directamente el contrato del motor existente
`Scenario` (nodos DAG, `choices`, `delta`, `later`, dos finales).
Los datos numéricos son efectos narrativos sintéticos sobre confianza,
capacidad, presupuesto, riesgo y evidencia, no evaluaciones reales del alumno.

- Capítulo 14: negociación de cambio fuera de contrato entre tres plantas,
  propiedad de datos, predicción no demostrada, autoridad de firmas, costos,
  concesiones con impacto lateral, trazabilidad y alternativas contractuales
  sin aceptación implícita. Los pedidos de desempeño individual no se
  habilitan por simular una decisión.
- Capítulo 15: convertir expectativas distintas en acuerdos versionados,
  distintos públicos y autorizaciones. Diferencia meta, firma, comunicación,
  acuse de lectura y comprensión comprobada. El SMS a pacientes y
  cualquier acceso externo sin permiso se mantienen bloqueados.
- Capítulo 16: identificar efectos de primer y segundo orden en trabajadores,
  comercios pequeños, proveedores, seguridad y costo transferido. El caso
  rechaza rutas laborales inseguras y el uso punitivo no autorizado de
  datos individuales. Ningún resultado adjudica responsabilidad legal.

### Consecuencias diferidas y decisiones significativas

| Capítulo / decisión | Delta inmediata del caso | Efecto futuro |
| --- | --- | --- |
| 14 `request/yes` | confianza +8, riesgo +12, capacidad +3 | `audit`: confianza -16, capacidad -14, riesgo +11 |
| 14 `proposal/study` | presupuesto -12, capacidad -9, evidencia +13, riesgo -3 | `audit`: presupuesto -6, evidencia +12 |
| 14 `proposal/replan` | presupuesto -16, capacidad -11, confianza +6, riesgo +2 | `audit`: capacidad -5, confianza +7 |
| 15 `handoff/broadcast` | capacidad +5, confianza +6, riesgo +12 | `incident`: confianza -14, capacidad -12, riesgo +11 |
| 15 `distribution/segmented` | capacidad -12, evidencia +14, confianza +6, riesgo -7 | `audit`: evidencia +11, confianza +5 |
| 15 `distribution/general` | capacidad -6, evidencia +7, confianza +2, riesgo +4 | `audit`: confianza -5, evidencia +7 |
| 16 `after-launch/headline` | confianza +6, capacidad +4, riesgo +12 | `shock`: confianza -15, riesgo +11, capacidad -8 |
| 16 `mitigation/rebalance` | capacidad -13, presupuesto -12, confianza +7, riesgo -7 | `audit`: confianza +7, evidencia +9 |
| 16 `mitigation/capacity` | capacidad +5, presupuesto -23, confianza +5, riesgo -4 | `audit`: presupuesto -8, evidencia +11 |

Todos los dossiers `ChapterEditorial` describen al menos cinco actores,
incertidumbres, notas por decisión, desenlaces y cuatro preguntas de
revisión humana. Las claves de competencias son descriptivas; completar una
ruta no otorga puntaje, certificación ni nivel validado.
Solo se redactó contenido real en ES; se declaran EN/PT/FR como pendientes.

### Auditoría de autoría, no certificación

El código recuperado mediante GitHub se inspeccionó en memoria con un
auditor estructural que reprodujo cambios de métricas y disparadores
`later` por secuencia. Resultado:

| Criterio | 14 | 15 | 16 |
| --- | ---: | ---: | ---: |
| Rutas terminables enumeradas | 1,416 | 2,136 | 3,024 |
| Rutas con al menos un efecto diferido aplicado | 1,416 | 2,136 | 3,024 |
| Desenlaces distintos | 2 | 2 | 2 |
| Métricas finales diferenciadas | 1,416 | 2,136 | 3,024 |
| Efectos diferidos sin resolver al terminar | 0 | 0 | 0 |
| Efectos disparados en destino incorrecto | 0 | 0 | 0 |
| Efectos duplicados | 0 | 0 | 0 |
| Métricas no finitas | 0 | 0 | 0 |
| Títulos de otros nodos visibles en vista mínima | 0 | 0 | 0 |

**Importante:** estos resultados son controles estructurales auxiliares.
No se ejecutaron `node --test`, `npm run typecheck`, pruebas en
entorno real, E2E ni validación de seguridad/tenancy. No registrar PASS
certificado en CI sin logs verificables.

### Catálogo y pruebas de los cinco lotes

- `lib/detroid/scenarios/index.ts` incorpora
  `DETROID_BATCH_05_SCENARIOS` como candidatos a integrar, sin
  importarlos en `server.ts`: **1 caso preexistente de sandbox, 15
  capítulos candidatos no servidos y 8 capítulos pendientes de código**.
- `lib/detroid/scenarios/editorial.ts` incorpora
  `DETROID_BATCH_05_EDITORIAL`, registro **editor-only**.
- Se ajustaron las expectativas del inventario en suites 01, 02, 03 y 04:
  15 candidatos, 8 solo editoriales, 16 escenarios contando el original.
  Los escenarios de los lotes anteriores permanecen intactos.
- `tests/detroid-scenarios-batch-05.test.mjs`: **21 tests escritos**
  (inventario, seis por capítulo y dos transversales). Verifican
  terminación exhaustiva, idempotencia, reproducción determinista,
  reglas de autorización simulada, inexistencia de puntuaciones,
  ocultamiento de futuras escenas, consecuencias únicas y rechazo de
  grafos mal formados, métricas desconocidas o nodos huérfanos.

Se recomienda ejecutar, en entorno CI con dependencias:

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs \
  tests/detroid-scenarios-batch-02.test.mjs \
  tests/detroid-scenarios-batch-03.test.mjs \
  tests/detroid-scenarios-batch-04.test.mjs \
  tests/detroid-scenarios-batch-05.test.mjs \
  tests/detroid-engine.test.mjs
npm run typecheck
```

Estado: **NOT RUN / sin logs de QA certificados**.

### Coordinación sin solapamientos

1. Frente 6: reconciliar los registros, autorizar cada ID/versión por
   campaña y contexto, probar aislamiento tenant, servir únicamente
   `learnerView` y verificar que el dossier editorial nunca llegue al cliente.
2. Frente 1: si se quiere interrogatorio y condiciones dinámicas,
   proponer extensión determinista y retrocompatible, nunca alterar
   motor desde este frente.
3. Frente 3: rubricas y evaluación humana no deben deducir certificación
   de valores sintéticos o una sola sesión.
4. Frente 5: visualización por etapa y dispositivos, estados de decisión
   con acceso protegido y traducciones reales todavía pendientes.

### Commits del lote 05

- Capítulo 14: `327ea0465243a162a01fd9f9f080ad74a74188b1`
- Capítulo 15: `ad60210638229be55b6529b118cdccf409ae7c28`
- Capítulo 16: `d8db0ae38ac5fd3004b9f7575dee739e93500fb8`
- Registro `index.ts`: `6c74fef2bf96581fa09a140cff0fe67d6b70b447`
- Registro `editorial.ts`: `629e086f46e078c05d21964c862f35a1a1935ff7`
- Ajustes suites anteriores: `12d726110751ee074461467043aa9afb539630bc`,
  `f8e94bed6c7c16cd6e59bfbe4d0140dd0821d33d`,
  `2b946fc6b56375e40e85d20c6a5aeb6251e6e2f4`,
  `cb992aec18e0f4995989af6f070d7d9a29dfafd1`
- Nueva suite: `46b2cc3264c951bb90345b6b4171a2e75117f7ff`

**Avance del frente narrativo:** 15/23 capítulos nuevos con código
(**65.2% de cobertura de capítulos**, no del sistema integrado).
Capítulo 1 preexistente se conserva; quedan 8 capítulos nuevos,
17–24. La referencia global de Detroid continúa en **27% sin
incremento certificado**, por falta de integración, QA y despliegue.

**Siguiente CONTINÚA:** lote 06, capítulos 17 «Recuperar la situación»,
18 «Cambiar el proceso» y 19 «Intereses y evidencia»,
sin tocar `main`, PR #262, servidor, motor ni producción.

---

## Lote 06 — capítulos 17, 18 y 19 (2026-10-27)

**Rama exclusiva:** `feat/detroid-chat-02-capitulos`. HEAD de partida del
lote: `cc7e80da5a1375c7fc6b0bc7861e87ba9ef9a3b5`.
**PR integrador #262:** `detroid`, DRAFT; SHA al comprobar:
`fd8be3ca651be71040e143ce688a525cc404cf45`.
Ningún cambio en `main`, `detroid`, servidor, API, frontend,
motor, Supabase remoto, Stripe ni producción.

### Tres simulaciones de contenido completas

| Nº y título | Empresa ficticia / ejercicio | Archivo | Nodos | Rutas estructurales | Decisiones por ruta | Finales |
| --- | --- | --- | ---: | ---: | --- | ---: |
| 17. Recuperar la situación | Altamar Servicios · recuperar SLA, turnos y confianza sin dañar al personal | `lib/detroid/scenarios/chapter-17.ts` | 15 | 1,128 | 7–10 | 2 |
| 18. Cambiar el proceso | Marea Alimentos · rediseñar trazabilidad, incentivos y controles seguros | `lib/detroid/scenarios/chapter-18.ts` | 16 | 2,928 | 8–12 | 2 |
| 19. Intereses y evidencia | Horizonte Servicios · exploración voluntaria de tres puestos profesionales internos | `lib/detroid/scenarios/chapter-19.ts` | 17 | 1,464 | 8–10 | 2 |
| **TOTAL LOTE 06** | Tres experiencias independientes, ES | Tres escenarios y dossiers | **48** | **5,520** | Ramificación causal | **6** |

- **Capítulo 17:** análisis de crisis posterior a una automatización de turnos:
  daños directos, backlog oculto, SLA desiguales, promesas comerciales,
  capacidad de soporte, descansos y alternativas de recuperación segura.
  No se pueden aprobar horas indebidas, sanciones ni compensaciones reales.
- **Capítulo 18:** detección de causas sistémicas de un fallo recurrente
  en despacho refrigerado: escáneres insuficientes, incentivos de volumen,
  registros manuales, idempotencia de reintentos, pilotaje sintético y
  pruebas negativas. Los lotes ambiguos permanecen retenidos; un
  documento de proceso no sustituye el cambio verificado.
- **Capítulo 19:** perfiles profesionales de analítica, gestión de proyectos
  y formación a partir de intereses, entrevistas, ejemplos de trabajo,
  contribución individual frente a colectiva y revisión de casos nuevos.
  **No es reclutamiento**: no busca vacantes, no recomienda un empleador,
  no asigna puestos, nivel de competencia ni certificación, y requiere
  consentimiento para compartir portafolios.

Todos los dossiers son editoriales, con mínimo cinco actores, cuatro
incertidumbres, notas por nodo no terminal, revisión de los dos finales
y cuatro preguntas de evaluación humana. Idioma escrito: **ES**;
`missingLocales=['en','pt','fr']` no implica traducciones completas.

### Ejemplos de efectos diferidos de decisiones (métricas ficticias)

| Capítulo y opción | Efecto inmediato | Efecto futuro |
| --- | --- | --- |
| 17 `incident/promise` | confianza +7, riesgo +10, capacidad +3 | `setback`: confianza -15, capacidad -10, riesgo +12 |
| 17 `recovery-plan/staged` | capacidad -11, presupuesto -12, evidencia +13, confianza +6, riesgo -7 | `audit`: confianza +7, evidencia +10 |
| 17 `recovery-plan/outsourced` | presupuesto -21, capacidad +6, evidencia +7, riesgo +3 | `audit`: presupuesto -7, confianza -2 |
| 18 `repeat/memo` | capacidad +4, confianza +4, riesgo +12 | `stress`: confianza -14, capacidad -9, riesgo +11 |
| 18 `implementation/technical` | capacidad -12, presupuesto -18, evidencia +13, riesgo -7 | `audit`: evidencia +12, presupuesto -6 |
| 18 `implementation/incentives` | capacidad -9, presupuesto -8, confianza +7, evidencia +7, riesgo -5 | `audit`: evidencia +10, confianza +4 |
| 19 `reflection/self-rating` | confianza +6, riesgo +11, capacidad +3 | `review`: confianza -12, riesgo +10, evidencia -5 |
| 19 `options/data-route` | presupuesto -8, capacidad -10, evidencia +13, riesgo -5 | `review`: evidencia +11, confianza +3 |
| 19 `options/learning-route` | presupuesto -9, capacidad -11, evidencia +12, riesgo -4 | `review`: confianza +5, evidencia +8 |

Las métricas `trust`, `capacity`, `budget`, `risk`,
`evidence` son variables **sintéticas de cada simulación**, no
costos reales, puntuaciones académicas ni credenciales de empleo.
El motor existente solicita justificación textual y confianza declarada;
las evidencias laborales requieren otro proceso con diversidad de
muestras, consentimiento y revisión humana.

### Auditoría estructural independiente sobre archivos recuperados

El código creado se volvió a leer desde la rama de GitHub y se analizó con
una reproducción en memoria de reglas de grafo, deltas, disparadores diferidos
y proyección actual; no se invocó `replay` original de Node.

| Criterio | Cap. 17 | Cap. 18 | Cap. 19 |
| --- | ---: | ---: | ---: |
| Rutas con llegada a terminal | 1,128 | 2,928 | 1,464 |
| Terminales diferentes | 2 | 2 | 2 |
| Métricas finales diferenciadas | 1,128 | 2,928 | 1,464 |
| Longitud de decisión | 7–10 | 8–12 | 8–10 |
| Rutas con efectos diferidos | 1,128 | 2,928 | 1,208 |
| Consecuencias diferidas sin resolver | 0 | 0 | 0 |
| Causas duplicadas o con destino equivocado | 0 | 0 | 0 |
| Métricas no finitas | 0 | 0 | 0 |
| Títulos futuros expuestos en proyección simple | 0 | 0 | 0 |

**Estado QA real: NOT RUN.** Los resultados de auditoría anteriores
son estructurales y **no** equivalen a aprobación del motor, Node,
TypeScript, CI, E2E, seguridad RLS ni revisión de contenido por experto.

### Archivos y regresiones

- `lib/detroid/scenarios/index.ts`: incorpora
  `DETROID_BATCH_06_SCENARIOS`, conserva lotes 01–05 sin cambiarlos
  y cuenta **1 escenario sandbox preexistente, 18 candidatos
  sin conectar y 5 capítulos sólo editoriales**.
- `lib/detroid/scenarios/editorial.ts`: incorpora
  `DETROID_BATCH_06_EDITORIAL` separado de cualquier servicio al alumno.
- `tests/detroid-scenarios-batch-01.test.mjs` hasta
  `tests/detroid-scenarios-batch-05.test.mjs`: ajustes mínimos de
  expectativas del catálogo a 18 candidatos y 5 editoriales.
- `tests/detroid-scenarios-batch-06.test.mjs`: **21 tests escritos**
  (catálogo, seis por capítulo y dos transversales). Los casos cubren
  `validateScenario`, reproducción completa con `replay`,
  idempotencia, efectos diferidos, ocultamiento de escenas futuras,
  rechazo de grafos inválidos, roles y metadatos editoriales,
  y prohibición de acreditaciones automáticas.

Comandos pendientes de ejecutar por QA en entorno de repositorio:

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs \
  tests/detroid-scenarios-batch-02.test.mjs \
  tests/detroid-scenarios-batch-03.test.mjs \
  tests/detroid-scenarios-batch-04.test.mjs \
  tests/detroid-scenarios-batch-05.test.mjs \
  tests/detroid-scenarios-batch-06.test.mjs \
  tests/detroid-engine.test.mjs
npm run typecheck
```

### Dependencias para integración

1. **Frente 6:** reconciliar carga por ID/versión, autorización en
   servidor y por tenant, divulgación progresiva, protección de los
   dossiers editoriales y pruebas QA de acceso a escenarios.
2. **Frente 1:** evaluar contratos opcionales de interrogatorios y
   herramientas de investigación determinista, sin tocar
   `lib/detroid/engine.ts` desde el Frente 2.
3. **Frente 3:** permitir lectura de experiencia profesional con
   procedencia, ayuda registrada, múltiples contextos y revisión
   humana; no derivar acreditaciones de métricas de simulación.
4. **Frente 5:** adaptar recorridos accesibles a web/Android,
   guardar textos traducidos cuando existan y proteger vistas futuras.
5. **Editor y QA:** revisión humana de coherencia, límites laborales y
   operativos, y ejecución real del conjunto completo de pruebas.

### Commits lote 06

- Capítulo 17: `dfb4763921020ebee00064743958a6064299b2e5`
- Capítulo 18: `e963877ebc929a5d5a7ca2caf4350e32df799674`
- Capítulo 19: `851ee53b98b7bdccfdad46e628620f675019c0e7`
- Registro escenarios: `1fef09c6c939c84b3b87594804b4c480b17205e8`
- Registro editoriales: `bfdccb025f98ec17d0908a7797e521caa9fd1f13`
- Ajustes de suites 01–05:
  `0b0e676baabdf87ef9d549faa637c4069b88aefd`,
  `cfb4f251474bb285cd413787035e658d96d75365`,
  `8a872742217a85f69493f78dae32bf8114d68712`,
  `cb97be0bff4fdec2d63408b3dbf15facb5b841dd`,
  `f7acb3fef979b20dcb17fa5ca7a419ea75721889`
- Suite lote 06: `e50786502e845c208ac2d741010321364e43381c`

**Avance exclusivo del frente:** 18/23 capítulos nuevos
codificados (78.3%), cinco pendientes del 20 al 24; capítulo 1
preexistente intacto. **Detroid global mantiene el 27% de
referencia, sin incremento certificado** por ausencia de
integración/QA/despliegue.

**Siguiente CONTINÚA:** lote 07, capítulos 20 «Caso puente»,
21 «Revisar la exploración», 22 «Proyecto integrador». Continuar
únicamente en esta rama, con tres capítulos completos y sin
desplegar ni fusionar.

---

## Lote 07 — capítulos 20, 21, 22 (27 octubre 2026)

**Rama:** `feat/detroid-chat-02-capitulos`, continuación del HEAD anterior
`93425b1293f7c016a2a2281a46485b8145541e79`.
**PR principal:** #262, `detroid`, DRAFT, SHA verificado al iniciar:
`fd8be3ca651be71040e143ce688a525cc404cf45`.
**Límites respetados:** no se modificaron `main`, `detroid`,
producción, Supabase remoto, Stripe, API, UI, motor ni archivos de
otros frentes. Sólo cambian escenarios, registros de autoría, tests
narrativos y esta bitácora.

### Capítulos con implementación candidata

| Número / capítulo | Empresa y caso ficticios | Archivo | Nodos | Rutas estructurales | Decisiones por ruta | Finales |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 20. Caso puente | Savia Cloud: Customer Success → Account Management / analítica | `lib/detroid/scenarios/chapter-20.ts` | 17 | 2,640 | 8–13 | 2 |
| 21. Revisar la exploración | Umbral Cooperativa: revisar portafolios, voluntariedad y sesgos | `lib/detroid/scenarios/chapter-21.ts` | 17 | 1,284 | 7–12 | 2 |
| 22. Proyecto integrador | Trama Circular: caso B2B con tres clientes y datos segregados | `lib/detroid/scenarios/chapter-22.ts` | 19 | 8,544 | 10–15 | 2 |
| **Total del lote** | Tres situaciones empresariales distintas | Tres nuevos `Scenario` y dossiers `ChapterEditorial` | **53** | **12,468** | Ramificaciones de varias etapas | **6** |

**20 — Caso puente.** Transfiere tareas desde diagnóstico de adopción
hacia negociación comercial y análisis de métricas. Separa obligaciones
por función y evidencia de autoría, y requiere explicar la ayuda utilizada.
No se calculan indicadores de ajuste laboral ni se ejecutan contratos.
No se cruza información individual entre las tres áreas del cliente.

**21 — Revisar la exploración.** Compara portafolios de distinta
dificultad y asistencia, previene sesgos de selección, explica
condiciones de accesibilidad y diferencias entre repetición y
transferencia, y reconoce consentimiento revocable y la opción legítima
de no cambiar de puesto. No se generan rankings ni evaluaciones
profesionales vinculantes.

**22 — Proyecto integrador.** Simula comprensión de objetivos,
diagnóstico y atribución, priorización, autorización multiempresa,
dependencias, capacidad, negociación, ensayo aislado y consecuencias.
Tres empresas clientes ficticias nunca comparten datos personales.
No existe desenlace que otorgue permisos, publique producción ni
acredite una competencia automáticamente.

Todos los escenarios usan `Scenario` del motor puro existente:
nodos DAG, opciones `Choice` con `delta` y efectos `later`.
Los dossiers son materiales de revisión editorial y humana: actores,
información conocida e incierta, notas de cada nodo no terminal,
limitaciones, objetivos de puesto y preguntas de revisión. Los
valores iniciales y cambios representan **recursos simulados**, no
notas o puntuaciones de los alumnos.
**Idioma terminado:** español. Inglés, portugués y francés siguen
registrados como `missingLocales`; no se declaran traducidos.

### Consecuencias ejemplares para reconciliación posterior

| Escenario, nodo/opción | Cambio inmediato ficticio | Cambio diferido ficticio |
| --- | --- | --- |
| 20 `transfer/sell` | confianza +6, presupuesto -10, riesgo +12 | `setback`: confianza -14, presupuesto -8, riesgo +11 |
| 20 `execution/adoption` | capacidad -11, presupuesto -8, confianza +6, evidencia +12, riesgo -5 | `audit`: evidencia +10, confianza +4 |
| 20 `execution/analysis` | capacidad -12, evidencia +16, presupuesto -5, riesgo -7 | `audit`: evidencia +12, capacidad -3 |
| 21 `review-request/rank-now` | confianza +6, capacidad +4, riesgo +12 | `audit`: confianza -15, evidencia -9, riesgo +13 |
| 21 `communication/specific` | capacidad -9, evidencia +16, confianza +5, riesgo -7 | `audit`: confianza +6, evidencia +10 |
| 22 `mandate/big-promise` | confianza +7, capacidad +4, riesgo +13 | `shock`: confianza -16, riesgo +13, capacidad -12 |
| 22 `execution/workflow` | capacidad -12, presupuesto -15, evidencia +14, riesgo -7 | `audit`: evidencia +12, confianza +5 |
| 22 `execution/academy` | capacidad -11, presupuesto -10, evidencia +12, confianza +5, riesgo -5 | `audit`: confianza +6, evidencia +11 |
| 22 `execution/dashboard` | capacidad -13, presupuesto -9, evidencia +16, riesgo -8 | `audit`: presupuesto -5, evidencia +14 |

### Auditoría estructural de autoría (NO pruebas oficiales Node)

Se releyó el código de GitHub y se recorrieron las ramas posibles,
aplicando deltas y efectos según el contrato determinista inspeccionado.
Se auditaron completitud del grafo, unicidad de opciones, claves
permitidas, finales, disparos causales y una proyección mínima de
los datos autorizados del nodo actual.

| Control estructural | Cap. 20 | Cap. 21 | Cap. 22 |
| --- | ---: | ---: | ---: |
| Rutas enumeradas hasta un final | 2,640 | 1,284 | 8,544 |
| Finales distintos | 2 | 2 | 2 |
| Rutas que tuvieron algún efecto diferido | 2,640 | 1,108 | 8,544 |
| Efectos diferidos programados y aplicados | 3,300 | 1,372 | 10,680 |
| Efectos pendientes al finalizar | 0 | 0 | 0 |
| Destinos causales incorrectos/duplicados | 0 | 0 | 0 |
| Métricas no finitas | 0 | 0 | 0 |
| Títulos de otras escenas en vista mínima | 0 | 0 | 0 |
| Resultados numéricos distintos | 2,640 | 1,284 | 8,544 |

**Limitación crítica:** se ejecutó auditoría estructural en memoria
sobre el material recuperado, no `node --test`, no `replay` real
del proyecto, no compilación TypeScript, no QA de servicios, no E2E,
no pruebas RLS y no CI certificado. No se atribuye PASS oficial.

### Catálogo, pruebas y compatibilidad

- `lib/detroid/scenarios/index.ts`: agrega
  `DETROID_BATCH_07_SCENARIOS`. Nuevo inventario:
  **1 capítulo sandbox preexistente, 21 candidatos sin conexión al
  servidor y 2 capítulos solo editoriales** (23–24).
- `lib/detroid/scenarios/editorial.ts`: agrega
  `DETROID_BATCH_07_EDITORIAL`, restringido al trabajo editorial.
- Suites `tests/detroid-scenarios-batch-01.test.mjs` a
  `batch-06.test.mjs`: expectativas del inventario actualizadas;
  se mantienen los tests y los escenarios de lotes anteriores.
- `tests/detroid-scenarios-batch-07.test.mjs`: **21 tests nuevos
  escritos**, con una prueba de catálogo, seis por capítulo y dos
  invariantes transversales. Incluyen enumeración completa con el
  `replay` existente, consecuencias únicas, idempotencia,
  rechazo de entradas ilegales, campos ocultos, restricciones
  editoriales y ausencia de clasificaciones profesionales automáticas.
  Por el mayor número de rutas del capítulo 22, la suite reutiliza
  resultados de recorridos completos y limita repeticiones innecesarias
  en aserciones representativas.

Comandos sugeridos de verificación formal en una copia del repositorio
con Node/TypeScript habilitados:

```bash
node --test tests/detroid-scenarios-batch-01.test.mjs \
  tests/detroid-scenarios-batch-02.test.mjs \
  tests/detroid-scenarios-batch-03.test.mjs \
  tests/detroid-scenarios-batch-04.test.mjs \
  tests/detroid-scenarios-batch-05.test.mjs \
  tests/detroid-scenarios-batch-06.test.mjs \
  tests/detroid-scenarios-batch-07.test.mjs \
  tests/detroid-engine.test.mjs
npm run typecheck
```

Resultado formal: **NOT RUN**, sin logs de CI de este lote.

### Integración y responsabilidades restantes

1. **Frente 6:** verificar carga por escenario/versión, permisos
   por tenant, disponibilidad por capítulo y salida de `learnerView`;
   nunca exponer `ChapterEditorial` ni escenas futuras. Ejecutar
   pruebas y revisar regresiones antes de proponer integración.
2. **Frente 1:** si se necesitan observaciones ocultas, árbol causal
   condicionado o entrevistas dinámicas, proponer extensiones
   deterministas sin modificar el motor desde Frente 2.
3. **Frente 3:** mapear fuentes, autoría, asistencia y diversidad de
   casos a evidencias revisables sin convertir `trust`,
   `evidence` u otras métricas ficticias en competencia concedida.
4. **Frente 5:** adaptar narrativas a escritorio y Android,
   accesibilidad, navegación por etapas y traducciones reales.
5. **Editorial/QA:** contraste humano por puesto y sector, consistencia
   de lenguaje y seguridad de contenidos, revisión de condiciones
   de privacidad y cumplimiento de tests en entorno real.

### Commits del lote 07

- Capítulo 20: `eb901db615545fa03d8622e14806478036a62564`
- Capítulo 21: `ac2cebb80768c67452297209b4de1019537092bf`
- Capítulo 22: `bb6e3e31b7af4e254a45cf6261b5995f21dd7f07`
- Registro de escenarios: `87c4e1e78804aa994b2e53f94631ba6e279c8b56`
- Registro editorial: `e72f021bd96af7e25278319a44acc40c46baf3d9`
- Actualización de tests 01–06:
  `e285c031faa47296325a6ac80009883ba12bde9a`,
  `c3e03f96799fe40275adf7bd60787f978d28d1fa`,
  `d4961a32c2c44635307173d645114864301cea47`,
  `ef3b6f699be970f0194cd9b80b71d6298b0c387d`,
  `f372d7ee138dbe3e969b51a851318f788c8774b2`,
  `8d12d68e90b5236f7df519e0e4c21d9f29acb6ad`
- Suite nueva: `94e1486ad1e7d68eaec104dcf64aa11fcd70394c`

**Progreso del Frente 2:** 21/23 capítulos nuevos codificados
(**91.3% de cobertura narrativa por capítulos**); permanecen dos
editoriales pendientes, 23 «Caso nuevo» y 24 «Plan de desarrollo».
El capítulo 1 preexistente sigue sin modificaciones. Nada del lote 07
ha sido activado en servidor.

**Porcentaje global Detroid:** conservar **27% de referencia** hasta
integración, pruebas Node, typecheck, QA, autorizaciones de seguridad
y verificación de despliegue. No sumar código no integrado a ese valor.

**Siguiente CONTINÚA:** lote 08 final de autoría narrativa:
capítulos 23 «Caso nuevo» y 24 «Plan de desarrollo», más reconciliación
global de evidencias del Frente 2 sin modificar motor, producción
ni `detroid`.

---

## Lote 08 — cierre del Frente 2 · capítulos 23 «Caso nuevo» y 24 «Plan de desarrollo»

**Fecha de cierre de autoría:** 2026-10-27. Rama exclusiva
`feat/detroid-chat-02-capitulos`. HEAD de partida:
`32a608af5bdb03c15e2df8245090620e9debd421`.
El PR #262 `detroid` continúa en DRAFT con HEAD previo
`fd8be3ca651be71040e143ce688a525cc404cf45`.
No se fusionó, desplegó, alteró producción/Stripe/Supabase remoto,
ni se modificó motor, API, UI ni archivos de otros frentes.

### Simulaciones creadas

| Nº y título | Contexto ficticio | Archivo | Nodos | Rutas estructurales | Decisiones por ruta | Finales |
| --- | --- | --- | ---: | ---: | --- | ---: |
| 23 «Caso nuevo» | Nexo Escenarios, feria corporativa: reservas, accesibilidad, aforos, proveedores y contratos | `chapter-23.ts` | 16 | 1,392 | 8–11 | 2 |
| 24 «Plan de desarrollo» | Brújula Empresas, desarrollo voluntario 30/60/90 con casos nuevos y revisión humana | `chapter-24.ts` | 18 | 4,256 | 9–14 | 2 |
| **Total lote 08** | Dos ejercicios completos, ambos con dossier editorial privado | 2 archivos TS | **34** | **5,648** | Narrativas por etapas | **4** |

**Capítulo 23:** evalúa transferencia a un caso no practicado de
organización de eventos B2B. Explora dos recintos, reservas con
titulares distintos, falta de accesibilidad, permisos de asistentes,
riesgo de costos y cambios imprevistos de proveedores. Permite
contención y comparación de opciones pero nunca realiza reservas,
compras, contratos ni validaciones operativas reales.

**Capítulo 24:** convierte intereses y muestras de trabajo ficticias
en un plan voluntario de 12 semanas, organizado como 30/60/90
días con horarios realistas, metas observables por tarea, práctica
guiada y autónoma, consentimiento revocable, revisión humana,
reevaluación de preferencias y la opción de no cambiar de puesto.
Ninguna salida acredita dominio o garantiza ascenso/certificación.

Los valores de `trust`, `capacity`, `budget`, `risk` y
`evidence` son recursos sintéticos de la historia, **no una
calificación del usuario, sueldo, competencia, certificado o ROI
real**. Solo hay contenido textual en español; `en/pt/fr`
permanecen explícitamente pendientes.

### Ejemplos de causalidad del lote

| Opción | Delta inmediata simulada | Efecto diferido en escena |
| --- | --- | --- |
| 23 `handoff/announce` | confianza +7, capacidad +3, riesgo +12 | `reversal`: confianza -16, capacidad -9, riesgo +12 |
| 23 `plan/records` | capacidad -11, presupuesto -8, evidencia +15, riesgo -7 | `audit`: evidencia +12, confianza +3 |
| 23 `plan/access` | capacidad -10, presupuesto -12, confianza +6, evidencia +11, riesgo -8 | `audit`: confianza +7, evidencia +9 |
| 24 `planning-request/auto-level` | confianza +7, riesgo +11, capacidad +3 | `review`: confianza -15, evidencia -9, riesgo +12 |
| 24 `options/analysis-track` | capacidad -11, presupuesto -11, evidencia +14, riesgo -6 | `review`: evidencia +12, confianza +4 |
| 24 `options/coord-track` | capacidad -10, presupuesto -10, evidencia +12, confianza +5, riesgo -6 | `review`: confianza +7, evidencia +10 |

### Comprobaciones estructurales independientes del lote 08

Los dos archivos se recuperaron de GitHub después de guardarse.
Se inspeccionaron grafo, alcanzabilidad, claves válidas, rutas,
aplicación de efectos `later`, multiplicidad, consecuencias
numéricas y una proyección mínima del nodo actual.

| Comprobación | Cap. 23 | Cap. 24 |
| --- | ---: | ---: |
| Rutas terminables | 1,392 | 4,256 |
| Desenlaces alternativos | 2 | 2 |
| Rutas con efectos diferidos | 1,392 | 3,736 |
| Efectos programados = aplicados | 1,776 | 4,744 |
| Efectos pendientes al finalizar | 0 | 0 |
| Causas duplicadas o destino inválido | 0 | 0 |
| Métricas no finitas | 0 | 0 |
| Títulos futuros en proyección mínima | 0 | 0 |
| Estados numéricos finales distintos | 1,392 | 4,256 |

**Advertencia de QA:** se ejecutaron únicamente controles
estructurales auxiliares. Esto **no** confirma
`validateScenario` ni `replay` con Node en CI, `tsc`,
comportamiento de cliente, RLS, permisos de tenant o seguridad
real. El conjunto formal permanece **NOT RUN**.

### Reconciliación global · 8 lotes, 23 capítulos nuevos

Se recuperó nuevamente de GitHub cada uno de los **23 archivos
`chapter-02.ts` ... `chapter-24.ts`** y se volvió a
inspeccionar su grafo dirigido, rutas terminables, nodos
alcanzables, claves de métricas y `later.at` pendiente.
Los resultados corresponden a los 23 capítulos candidatos
y no incluyen las rutas del capítulo 1 preexistente.

| Lotes | Capítulos | Nodos | Rutas hasta un terminal | Efectos pendientes detectados |
| --- | --- | ---: | ---: | ---: |
| 01–02 | 02–07 | 72 | 1,704 | 0 |
| 03–04 | 08–13 | 93 | 5,980 | 0 |
| 05–06 | 14–19 | 97 | 12,096 | 0 |
| 07–08 | 20–24 | 87 | 18,116 | 0 |
| **TOTAL** | **23 capítulos** | **349** | **37,896** | **0** |

**Cobertura editorial: 8 etapas × 3 capítulos = 24/24 capítulos
con código**, de los cuales 1 es escenario existente de sandbox
y 23 son material candidato no conectado.
Todos los 23 escenarios nuevos contienen finales alternativos,
dossiers de actores/rol/empresa ficticia, decisiones con
tradeoffs y revisión humana. Ningún caso nuevo libera
certificación automática.

### Archivos y pruebas de regresión

- `lib/detroid/scenarios/index.ts`: importa
  `CHAPTER_23`, `CHAPTER_24`, registra
  `DETROID_BATCH_08_SCENARIOS` y completa
  `DETROID_AUTHORED_SCENARIOS` con 24 entradas ordenadas.
  El estado real del inventario ahora es
  `active_sandbox=1`, `candidate_unwired=23`,
  `editorial_only=0`. No se añadió ruta al servidor.
- `lib/detroid/scenarios/editorial.ts`: importa solo
  metadatos de los dos capítulos nuevos mediante
  `DETROID_BATCH_08_EDITORIAL`.
- Suites `tests/detroid-scenarios-batch-01.test.mjs` ...
  `batch-07.test.mjs`: únicamente se reconciliaron
  las aserciones del inventario y cardinalidad a 24;
  **no se cambiaron escenarios ni pruebas funcionales previas**.
- Nueva suite `tests/detroid-scenarios-batch-08.test.mjs`:
  **15 pruebas Node escritas pero no ejecutadas**.
  Incluye inventario, seis pruebas por capítulo y dos
  invariantes finales. Propone verificación con motor
  `validateScenario` y `replay`, efectos diferidos,
  idempotencia, acceso a escenas futuras, notas editoriales,
  rechazo de métricas/nodos ilegales y ausencia de
  clasificaciones, empleos o credenciales automáticas.

Ejecución requerida antes de integración:

```bash
npm ci
npm run typecheck
node --test tests/detroid-scenarios-batch-*.test.mjs
npm test
```

La ejecución deberá quedar documentada con SHA y evidencia
`PASS/FAIL/BLOCKED` por fase. No hay evidencia de ejecución
formal de las suites de ocho lotes en este frente.

### Entrega técnica al Frente 6 · integración y certificación

**Listo para revisión de integración, pero NO para producción.**

1. Leer inventario y ocho suites, comprobar que el orden
   capítulo/número/etapa/ID/version es exacto y que ningún
   registro nuevo se sirve al cliente sin autorización.
2. Ejecutar `npm ci`, `npm run typecheck`,
   `node --test tests/detroid-scenarios-batch-*.test.mjs`
   y `npm test` con logs, SHA, resultados y regresiones.
3. Reconciliar contra motor y otros frentes los contratos
   `Scenario`, `ChapterEditorial`, causas diferidas y
   permisos por usuario, organización y campaña. Verificar
   aislamiento multiempresa y que un cliente no puede elegir
   escenas futuras, otras organizaciones ni estados derivados.
4. **Riesgo de empaquetado/editorial:** los dossiers
   `CHAPTER_NN_EDITORIAL` están exportados desde los mismos
   módulos TS que `CHAPTER_NN`. Aunque el registro
   `editorial.ts` es separado, antes de conectar al frontend
   se debe verificar tree-shaking, límites `server-only`,
   artefactos del bundle y respuesta API para asegurar que
   no se envían secretos de autoría y finales futuros.
5. Completar localizaciones reales EN/PT/FR y revisar
   accesibilidad de cada decisión y condiciones de trabajo
   con criterio experto. No considerar idiomas pendientes
   como entregados.
6. Diseñar vinculación con el Frente 3 respetando
   procedencia, asistencia y evaluación humana. No
   derivar certificación, ranking ni ascenso de métricas
   ficcionales de los casos.
7. Mantener PR #262 en DRAFT, sin merge o release
   hasta obtener autorizaciones y QA cruzado.

### Commits lote 08

- Capítulo 23: `01be9479fdaab012270bb301a9fca4676823bad8`
- Capítulo 24: `f66ccbd880d1c8d39337ecd2fc4c6fd14f363904`
- Registro `index.ts`: `762241ceb7a53298891b73d6e413112bb10cf2da`
- Registro `editorial.ts`: `ea56eac12f7b8b4690cf7e183b28a70960cb420c`
- Correcciones de inventario 01–07:
  `24cef41e611d6bb6e47572f06212d6b182832be2`,
  `105607d2f39fa53c15e31fb60b448f10b780b01a`,
  `0462290dec775cb46e5a4a1150abd81dfb41aeef`,
  `2d074fcbb9f402760661f0b387b82ec627512fae`,
  `20658047c9891cb125431a2e29ed50b215beebe9`,
  `2794dc6f4eae8053325f95339d3dc1c4d59e3abe`,
  `e27ed2549017ff523173b0bd1c142d6809d148ab`
- Suite lote 08: `f8f190b4e52d47f05671d0af362791fce7e3a251`

### Conclusión de autoría

**Frente 2 · contenido de los 23 capítulos nuevos: 100% codificado**,
con auditoría estructural completa. **Certificación, ejecución de QA,
integración, permisos, traducción y despliegue: pendientes.**
La cifra **27% global Detroid** permanece como referencia
histórica, sin incremento certificado en este frente.
No realizar nuevos capítulos de relleno; el siguiente paso
responsable es la validación cruzada y reconciliación del Frente 6.

---

## Endurecimiento previo a integración · aislamiento de material editorial (2026-10-27)

**Motivo:** al completar los 24 capítulos se identificó un riesgo
de empaquetado para el Frente 6. Los 23 módulos
`lib/detroid/scenarios/chapter-02.ts`…
`chapter-24.ts` contenían inicialmente tanto el escenario de
práctica `CHAPTER_NN` como el dossier privado
`CHAPTER_NN_EDITORIAL`. Un mero registro
`editorial.ts` separado no demuestra que los datos privados
queden fuera de los artefactos públicos al importar escenarios.

### Corrección concreta implementada en esta rama

- Se movieron **23 dossiers editoriales** a archivos
  `lib/detroid/scenarios/editorial-chapters/chapter-NN.ts`.
  Cada uno exporta únicamente `CHAPTER_NN_EDITORIAL`
  y conserva íntegros los actores, las notas de elección, las
  interpretaciones del desenlace y la revisión humana.
- Los 23 `lib/detroid/scenarios/chapter-NN.ts` exportan ahora
  **exclusivamente** el objeto del tipo `Scenario`, sin
  importar `ChapterEditorial` ni incluir notas privadas de
  autoría.
- `lib/detroid/scenarios/editorial.ts` obtiene sus 23
  importaciones exclusivamente desde `editorial-chapters/`;
  `lib/detroid/scenarios/index.ts` continúa importando únicamente
  los módulos de escenarios y mantiene el catálogo exacto
  de 24 capítulos (1 sandbox; 23 candidatos no conectados).
- No se modificaron el motor, el contrato `types.ts`,
  `campaign.ts`, rutas de servidor, interfaces ni producción.

### Evidencia de no-regresión de la refactorización

Se descargaron de nuevo los 23 escenarios y 23 dossiers desde la rama
modificada y se compararon campo por campo mediante representación
JSON con la versión anterior del Frente 2 en el commit
`1bfc0a17a5a33358dfba498d21d248c5982534df`.

| Rango | Escenarios idénticos | Dossiers idénticos | Datos editoriales en escenario |
| --- | ---: | ---: | ---: |
| Capítulos 02–07 | 6/6 | 6/6 | No |
| Capítulos 08–13 | 6/6 | 6/6 | No |
| Capítulos 14–19 | 6/6 | 6/6 | No |
| Capítulos 20–24 | 5/5 | 5/5 | No |
| **Total** | **23/23** | **23/23** | **Ninguno** |

**Importante:** igualdad de objetos y separación de fuentes no
sustituyen la inspección real del bundle, API y controles de acceso;
antes de incorporar los escenarios a la UI, el Frente 6 debe
confirmar mediante pruebas de build que ni `editorial-chapters`
ni `editorial.ts` entran en bundles de usuario o respuestas API.

### Corrección de regresión real encontrada

En `tests/detroid-scenarios-batch-03.test.mjs`, una prueba
histórica comparaba `ids.slice(7)` con solo los capítulos 08–10
y exigía `new Set(ids).size === 10`, pese a que el catálogo
ya contiene 24 escenarios. Esa aserción estaba desactualizada
y fallaría sin representar un defecto del motor.
Se corrigió a `ids.slice(7,10)` y a cardinalidad dinámica
`DETROID_AUTHORED_SCENARIOS.length`.
Commit: `99b42adbc222e76dfb022b8b5347035c37e882fe`.

### Nueva suite de guardia de separación

`tests/detroid-scenarios-batch-09.test.mjs`,
commit `5feacd431b89c2e709ad812196396ae87c0a8678`,
contiene **7 pruebas Node nuevas** escritas para exigir:

1. Catálogo contiguo de 24 escenarios, 23 aún no servidos.
2. Ausencia de dossiers privados en los 23 módulos de práctica.
3. Dossiers separados y registro editorial sin importar
   escenarios públicos como fuente de revisión.
4. Identidad, orden, versión y completitud editorial.
5. Validación estructural de los 24 escenarios con
   `validateScenario`.
6. Ausencia de importaciones cruzadas entre capítulos.
7. Preservación del único escenario preexistente de sandbox.

Las **suites 01–09** quedan listas para **ejecución formal pendiente**:

```bash
npm ci
npm run typecheck
node --test tests/detroid-scenarios-batch-*.test.mjs
npm test
```

En este frente **NO se han ejecutado** `node --test`, `tsc`,
`npm test` ni inspección de bundle; sin logs reales no se
registran PASS de QA. La rama tiene cambios de fuente,
pruebas y documentación, sin afectar PR #262 DRAFT.

### Resultado y siguiente responsable

**Frente 2:** contenido completo 23/23, catálogo
24/24 y aislamiento de dossiers completado como código
candidato; la cobertura editorial permanece **100%**.
Las 37,896 rutas estructurales se preservan porque sus
objetos `Scenario` no cambiaron. El **avance global de
Detroid continúa en 27% de referencia**, sin incremento
de certificación.

**Frente 6 debe ahora ejecutar Node/TypeScript, reconciliar
la rama, revisar el bundle, verificar el aislamiento multiempresa
y documentar PASS/FAIL/BLOCKED por SHA antes de considerar
integración.** No fusionar ni desplegar automáticamente.

---

## Preparación de integración — catálogo público desacoplado (2026-10-27)

**Objetivo:** reducir el riesgo de exponer por accidente escenarios
no publicados al construir la navegación de Garciloga para PC/Android,
sin activar ningún capítulo nuevo en el servidor.

### Nuevo contrato de presentación segura

Se creó `lib/detroid/scenarios/public-catalog.ts` con la
exportación `DETROID_PUBLIC_CHAPTER_CATALOG` y el tipo
`DetroidPublicChapter`. Su salida tiene exactamente:

- `chapterNumber`, `stageId`, `stageTitle`, `title`, `locale`
  y `availability`.
- `availability='sandbox'` sólo para capítulo 1.
- `availability='unreleased'` para capítulos 2–24.
- **Sin** identificador de escenario, versión, opciones,
  nodos narrativos, métricas, efectos, comandos ni dossiers
  editoriales; la visibilidad de una tarjeta nunca significa
  autorización de inicio de simulación.

Para garantizar un límite de importación efectivo, este archivo
**no importa ningún otro módulo**. Duplica únicamente los
títulos públicos de `DETROID_STAGES`, y las pruebas
los comparan de manera exacta para detectar cambios no
sincronizados. La opción de importar `campaign.ts`
se descartó porque ese archivo incorpora el capítulo 1
de sandbox como valor ejecutable y no es necesario
para renderizar el catálogo.

**Verificación de fuentes recuperadas:** 8 etapas y 24 títulos
iguales a la referencia del proyecto; cero importaciones
del módulo público; lista de 23 imports numerados ordenados en
el registro de autoría. Este control es estático, no un build
o una prueba E2E.

### Cinco casos nuevos de regresión

`tests/detroid-scenarios-batch-10.test.mjs` cubre:

1. Integridad de 8 etapas y 24 títulos públicos.
2. Estado sandbox exclusivamente en capítulo 1.
3. Exclusión de campos de escenario privados y
   metadatos editoriales de tarjetas públicas.
4. Módulo de catálogo sin importaciones y con títulos
   autónomos.
5. Ausencia de exposición de estructuras de escenas
   y valores de decisión en el esquema público.

**Commits:**
- `5c949a6b1ccb10209ac7f8805ef90b903c398cef`:
  primera versión del catálogo.
- `a408a772d280aaf1d9d2688f4b92d37fa059dec5`:
  primera suite de pruebas.
- `c373ec335c8b53e5731eb9b04061d7798f192061`:
  catálogo sin importaciones, evitando arrastrar incluso
  la escena inicial del sandbox.
- `e71db1b254b098bfaed96b9e32e58ca265f13a45`:
  actualización de la prueba de cero dependencias.

### Comprobación del servidor existente (sólo lectura)

Se inspeccionó `lib/detroid/server.ts` en la rama. Actualmente
utiliza `FIRST_CHAPTER` para la resolución de escenarios y
comprueba `detroidEnabled` y sesión autorizada.
**No se cambió ese archivo ni se abrió una ruta de ejecución
para candidatos.** El catálogo nuevo no participa
automáticamente en la autorización de servicios.

### Bloqueo de validación oficial

Se intentó `git ls-remote https://github.com/Garciloga/codezero.git HEAD`
en el contenedor de pruebas disponible. El entorno devolvió:
`Could not resolve host: github.com`. El contenedor dispone
de Node v22, pero no tiene acceso de red para clonar este
repositorio privado; no se usó GitHub Actions para ejecutar
test suites en esta rama.

**Consecuencia:** `npm ci`, `npm run typecheck`,
`node --test tests/detroid-scenarios-batch-*.test.mjs`,
`npm test`, E2E y revisión de bundles siguen
**NOT RUN / BLOCKED por entorno**, no `PASS`.
Las comprobaciones de metadatos y contenido hechas mediante
lectura de fuentes no sustituyen dichas ejecuciones.

### Entrega priorizada al Frente 6

1. Ejecutar las **10 suites narrativas** 01–10 con Node en
   repositorio auténtico y registrar SHA, total y resultados
   PASS/FAIL/BLOCKED (además de `npm run typecheck` y CI).
2. Revisar el árbol de importaciones y el bundle cliente:
   la UI puede importar exclusivamente
   `public-catalog.ts` para listar los capítulos, pero **no**
   `scenarios/index.ts` ni `scenarios/editorial.ts`.
3. Verificar en servidor permisos por usuario/tenant y
   gate de disponibilidad antes de habilitar candidatos.
   La marca `unreleased` es metadata, no control de acceso.
4. Si se cambian nombres en `DETROID_STAGES`,
   actualizar el catálogo espejo y verificar sus pruebas
   de igualdad antes de integrarlo.
5. Mantener separados los efectos sintéticos de casos
   profesionales de cualquier evaluación de competencias,
   empleo, finanzas reales o emisión de certificados.

**Alcance de este frente:** catálogo preparado, 24 capítulos
codificados y 23 candidatos sin conectar. No merge,
no despliegue, no modificaciones a `main`, `detroid`,
producción, Stripe ni Supabase remoto. El **27% global**
es solamente una referencia anterior no recertificada.

---

## Auditoría de semántica de métricas y gate de publicación (2026-10-27)

La revisión estática de 23 escenarios terminables detectó un riesgo de
interpretación visual relevante para los frentes de integración y UX:
`Metrics` es `Record<string, number>`, un conjunto de
**saldos ficticios con signo y sin límite superior/inferior de 0–100**.
El motor verifica finitud pero no normaliza ni limita los resultados.
En este punto, asignar formato de porcentaje, progreso educativo,
nota o probabilidad a los saldos sería incorrecto.

### Auditoría cuantitativa de los 23 capítulos nuevos

Se recuperaron desde GitHub los objetos `Scenario` ya separados de
sus dossiers, se reprodujeron algebraicamente los deltas inmediatos
y `later` en cada ruta hasta su final. Las medidas siguientes cuentan
**rutas**, no personas ni intentos de usuario; una ruta puede aparecer
en varias categorías.

| Rango de capítulos | Rutas totales | Capacidad < 0 | Riesgo < 0 | Evidencia > 100 | Confianza > 100 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 02–07 | 1,704 | 22 | 57 | 141 | 0 |
| 08–13 | 5,980 | 1,500 | 2,131 | 4,433 | 0 |
| 14–19 | 12,096 | 6,635 | 6,455 | 10,604 | 149 |
| 20–24 | 18,116 | 14,414 | 14,215 | 17,978 | 18 |
| **Total** | **37,896** | **22,571** | **22,858** | **33,156** | **167** |

- **Capacidad negativa**: déficit de recursos dentro de la
  simulación, no horas disponibles negativas en una empresa real.
- **Riesgo negativo**: mitigación neta respecto a la referencia,
  no probabilidad física inferior a cero ni garantías de seguridad.
- **Evidencia por encima de 100**: acumulación de señales narrativas,
  no una nota superior a 100%, competencia acreditada ni grado
  de dominio personal.
- **Confianza superior a 100**: saldo narrativo no normalizado,
  no una encuesta o calificación social.

La auditoría no detectó cambios de datos del motor; revela una
**necesidad de interpretación**, que conviene atender antes de
exponer estas cifras en web o Android. No se alteraron ni
normalizaron los deltas existentes, porque eso cambiaría
la causalidad previamente auditada y tocaría el contrato
de presentación del Frente 5.

### Nuevo contrato de dominio sin renderizado

`lib/detroid/scenarios/metric-semantics.ts` define:

- Las cinco claves permitidas: `trust`, `capacity`,
  `budget`, `risk`, `evidence`.
- Etiquetas y explicaciones en español, con significado de
  valores negativos por cada dimensión.
- La política explícita `signed_unbounded`, sin porcentaje,
  calificación, nivel, puntuación de empleados, dinero real
  ni asignación de credenciales.
- Un guard de claves con propiedad propia para impedir aceptar
  `__proto__`, `constructor` u otros identificadores
  ajenos a la lista narrativa.

Esto es **metadato para integración, no interfaz nueva ni motor
alternativo**. El Frente 5 conserva la decisión visual; el
Frente 6 debe verificar que nunca se presenten estas cifras
como barras 0–100%, aptitud laboral, un perfil certificado
o un valor financiero real.

### Suite de pruebas del lote 11

`tests/detroid-scenarios-batch-11.test.mjs` aporta **7 casos
escritos, no ejecutados con Node**: cobertura de claves
y deltas, política sin inferencias profesionales, descripciones
de valores negativos, rechazo de claves peligrosas,
demostración de resultados fuera de 0–100 en capítulo 22,
ausencia de un motor de calificación duplicado, y
un guard de publicación que exige que
`lib/detroid/server.ts` continúe resolviendo solo
`FIRST_CHAPTER`. La prueba del servidor deberá
actualizarse expresamente por Frente 6 cuando exista
una habilitación autorizada de nuevos capítulos.

**Commits:**
- `ade5295c7ae104f9248269aa1f8edb4a8e60eec0`:
  política editorial de métricas narrativas.
- `3a69de86cf1576e57b2da0808e00fc504b2bc153`:
  primera versión de la suite 11.
- `317440266bd2b837821692cfe1eb5a2c4c0a0e14`:
  guard de no-publicación en el servidor.

### Estado y próximos controles

El Frente 2 conserva **100% de autoría del catálogo
24/24** y ahora **11 suites de pruebas escritas** (01–11),
aún **NO RUN** para Node/TypeScript/CI por bloqueo de
acceso al repositorio privado desde el contenedor.
La verificación algorítmica anterior no equivale a
certificación de `replay` real ni seguridad RLS.

El Frente 6 debe ejecutar QA con SHA, decidir cómo exponer
progreso narrativo sin porcentajes ficticios, inspeccionar
bundles y mantener los candidatos deshabilitados hasta
cumplir permisos e integración. El **27% global de Detroid**
sigue siendo referencia no recertificada. No merge ni despliegue.

---

## QA offline con Node real y blobs idénticos a GitHub (2026-10-27)

**Novedad respecto a la indicación previa de bloqueo:** el contenedor
local sigue sin poder resolver `github.com`, por lo que no se
pudo clonar ni instalar la totalidad del repositorio. Sin embargo,
fue posible recuperar **cuatro archivos individuales originales**
a través de la conexión GitHub, materializarlos localmente y
corroborar cada copia con `git hash-object`.

| Archivo de la rama | SHA del blob GitHub = SHA del archivo local |
| --- | --- |
| `lib/detroid/engine.ts` | `c39e8338ec4011bb26877fd21563c11308b58c10` |
| `lib/detroid/campaign.ts` | `6782f186aebbce82c0ba4899b1e96302e4e62ccd` |
| `lib/detroid/scenarios/public-catalog.ts` | `8f7e024f2c74562c86b360c13eac21e190ff44ed` |
| `lib/detroid/scenarios/metric-semantics.ts` | `53bf9da87672ea0e6ec4374c1df7283fa6cb8151` |

### Resultados ejecutados

Entorno local: **Node v22.16.0** con flag
`--experimental-strip-types`; **TypeScript v5.8.3**.

1. Se ejecutaron dos pruebas dirigidas locales que recorren
   motor de sandbox, catálogo público, semántica de métricas,
   hashes exactos, validación de comandos y aislamiento de
   escenas. Comando:
   `node --experimental-strip-types --test smoke.test.mjs engine-smoke.test.mjs`.
   **PASS 14 / 14; FAIL 0**. Estos archivos de diagnóstico
   locales no se agregaron al repositorio porque son de
   ejecución auxiliar y contienen controles solapados.
2. Se verificó el typecheck local de los cuatro módulos
   genuinos, sin errores:
   `tsc --noEmit --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions --skipLibCheck engine.ts campaign.ts public-catalog.ts metric-semantics.ts`.
   **PASS únicamente en estos cuatro módulos.**
3. Se creó dentro de la rama la suite autocontenida
   `tests/detroid-scenarios-batch-12.test.mjs`,
   que importa **sólo estos cuatro módulos originales**,
   sin escenarios candidatos ni dossiers editoriales,
   base de datos o arranque de Next.js.
   Commit `615fb55e98ab3a9ce97a112afb7e11f9c6dd04ba`.
   Su blob GitHub y la copia local usada para las pruebas
   coinciden exactamente:
   `14c11273ff23664f11526cdcc579f55abf13d3f0`.
   Comando de ejecución:
   `node --experimental-strip-types --test tests/detroid-scenarios-batch-12.test.mjs`.
   **PASS 9 / 9; FAIL 0**.

El nuevo archivo de prueba comprueba:
`validateScenario` sobre el capítulo inicial,
reproducción determinista y cierre de rutas,
efectos diferidos que se activan una sola vez,
idempotencia y rechazos de comandos, salida
`learnerView` sin escenas futuras, validación
de nombre de empresa, paridad del catálogo
de 24 capítulos con sus ocho etapas, semántica
de métricas sin acreditación y rechazo de
claves como `__proto__`.

### Interpretación correcta de la evidencia

- **QA local PASS:** nueve pruebas de la nueva suite 12,
  con los cuatro módulos originales verificados por SHA.
  Las otras 14 pruebas auxiliares también se ejecutaron,
  pero se superponen y no se contabilizan como pruebas
  oficiales adicionales del repositorio.
- **TypeScript PASS parcial:** sólo los cuatro archivos
  validados localmente. No constituye `npm run typecheck`
  del proyecto ni compilación Next.js.
- **BLOCKED / NOT RUN:** suites existentes 01–11,
  23 escenarios candidatos, conjunto de test completo,
  pruebas E2E, multiempresa/RLS, verificaciones Android,
  integraciones, bundle real y despliegue.
- El capítulo inicial estaba definido en el PR #262 antes
  de este frente. Su QA positivo no demuestra que los
  otros 23 capítulos ya estén servidos o certificados.
- **Sin despliegues ni modificaciones de `main`,
  `detroid`, Stripe, Supabase o PR #262**.

### Próximos controles del Frente 6

1. Ejecutar en un checkout autorizado del repositorio
   `node --test tests/detroid-scenarios-batch-*.test.mjs`
   para **las 12 suites**, anotar SHA y conteos PASS/FAIL.
2. Ejecutar `npm run typecheck` y `npm test` completos.
3. Analizar aislamiento de `editorial-chapters` y el
   catálogo libre de importaciones en el bundle Next.js;
   validar controles de usuario y organización en servidor.
4. Conciliar métricas ficticias (con signo, no porcentajes)
   con la experiencia visual del Frente 5.
5. Retener el PR #262 en DRAFT y mantener capítulos
   2–24 fuera de producción hasta obtener resultados
   y autorizaciones cruzadas.

**Estado Frente 2:** autoría **100%**; preparación
de integración con **1 de 12 suites ya ejecutada con
PASS local** (suite 12), y las otras 11 pendientes.
El **27% global Detroid** sigue siendo referencia previa,
no porcentaje aumentado por un smoke parcial.

---

## Auditoría sobre el motor original y protección del catálogo (2026-10-27)

Se volvió a inspeccionar GitHub con el PR integrador **#262**
en `DRAFT` y sin modificar su HEAD. El punto de partida de
esta continuación en el Frente 2 era
`3a148bd33cf9dfd4bddc0c70797f968dc712a04d`.

### Validación del motor de la rama sobre todos los escenarios

Ante el bloqueo de DNS del contenedor local para clonar
`github.com`, se recuperaron mediante el conector
los 23 archivos completos `chapter-02.ts` …
`chapter-24.ts`, además del motor original
`lib/detroid/engine.ts`, blob SHA:
`c39e8338ec4011bb26877fd21563c11308b58c10`.

Para ejecutar **las funciones originales**, se retiraron
de la fuente del motor únicamente las declaraciones y
anotaciones de tipos de TypeScript; se mantuvo la lógica
JavaScript de `validateScenario`, `replay`,
`decide` y `learnerView`. El resultado se ejecutó
en el motor V8 del entorno de herramientas de
GitHub, no en el runner Node del repositorio.
Cada `Scenario` se recuperó y parseó desde el blob de
GitHub correspondiente, sin alterar sus datos.

Se enumeraron exhaustivamente las rutas, y **cada ruta
terminal se reprodujo con `replay` del motor original**
sobre su historia completa. Se verificó:

- `validateScenario` de cada candidato: grafo acíclico
  y nodos alcanzables, IDs y métricas válidos.
- Número esperado de rutas y **dos desenlaces** por caso,
  con `finished=true` y `pending=[]`.
- Eventos por decisión y valores numéricos finitos.
- **Todos los efectos diferidos programados**
  activados una única vez en su destino correcto,
  sin pérdidas o duplicados.
- Idempotencia de `decide` para una elección inicial por caso;
  rechazo de conflicto si se altera su justificación.
- Muestras de `learnerView` a través de dos trayectorias
  de cada capítulo; ausencia de títulos de escenas futuras
  o propiedades `pending`/`humanReview` en esas muestras.

| Capítulos | Candidatos | Rutas reproducidas | Efectos diferidos ejecutados | Resultado motor V8 |
| --- | ---: | ---: | ---: | --- |
| 02–13 | 12 | 7,684 | 8,648 | PASS |
| 14–24 | 11 | 30,212 | 37,012 | PASS |
| **Total** | **23** | **37,896** | **45,660** | **PASS — alcance descrito** |

El total de **45,660 efectos** cuenta activaciones a lo
largo de todas las rutas alternativas, no sucesos reales.
El número de rutas no es un conteo de usuarios.

**Limitaciones de la evidencia:** este procedimiento es
una ejecución *in-memory* del código fuente JavaScript del
motor tras eliminar las anotaciones TypeScript, **no** una
ejecución de `node --test` de las suites 01–11,
**no** `npm run typecheck` de la totalidad del repositorio
y **no** una prueba de bundle, autorización, Supabase RLS,
Android ni E2E. Las suites completas 01–11 conservan
el estado `NOT RUN` en el runner oficial. La suite
independiente 12 sí fue ejecutada con Node anteriormente,
con `PASS 9/9` y comprobación de SHA documentada arriba.
No se debe convertir este resultado en un porcentaje
certificado de Detroid.

### Corrección preventiva de estado público mutable

Se detectó que `DetroidPublicChapter` era `Readonly`
**sólo para TypeScript**: antes de esta continuación, los
objetos y el array `DETROID_PUBLIC_CHAPTER_CATALOG`
eran modificables en runtime, permitiendo a código de UI
alterar accidentalmente la etiqueta de disponibilidad
`unreleased`. Esto no otorgaba acceso al backend,
pero sí podría mostrar estados incorrectos.

Se actualizó `lib/detroid/scenarios/public-catalog.ts`
para aplicar `Object.freeze` tanto al array como
a sus 24 tarjetas. Se añadió un caso de prueba a
`tests/detroid-scenarios-batch-10.test.mjs`
(ahora **6 casos**), que comprueba el congelamiento
y rechaza modificaciones a `availability` y
agregados al catálogo.

Se ejecutó nuevamente la versión del módulo público
recuperada desde GitHub en V8 con eliminación mecánica
de tipos, y se confirmó:
**8 etapas, 24 títulos idénticos a `DETROID_STAGES`,
24 tarjetas congeladas, dos intentos de modificación
rechazados, cero divergencias.**

Commits:
- `7be4c88df7f8286013cdd67918a86368e0bb09a1`:
  `Object.freeze` del catálogo y de sus tarjetas.
- `d0a6e19cfc6db67dcb7c45f8e4e4e59642ca6d9e`:
  aserciones de inmutabilidad en suite 10.

La prueba del catálogo público sigue siendo
**una barrera de presentación, no autorización**. El
Frente 6 debe verificar permisos de acceso en servidor
antes de exponer cualquier capítulo 2–24. No se
ha creado ninguna ruta pública o endpoint de nuevos
capítulos.

### Estado resultante

- Frente 2 autoría: **23/23 escenarios nuevos completos**;
  catálogo total **24/24** contando el sandbox preexistente.
- Auditoría del motor original sin tipos: **37,896 rutas
  y 45,660 efectos diferidos PASS** en V8.
- Suite 12 con Node: **9/9 PASS** documentado en etapa previa.
- Suites 01–11 del repositorio: **NO RUN** con Node;
  `npm run typecheck` global y E2E: **NO RUN**.
- No cambios a archivos de motor, API, UI, políticas,
  producción, Stripe, Supabase remoto ni a PR #262.
- El **27% global de Detroid** sigue siendo valor
  de referencia sin certificación nueva.

**Entrega para Frente 6:** ejecutar suites 01–12
y typecheck completos en un checkout autorizado,
guardar logs, revisar bundle y RLS, y reconciliar
el catálogo inmutable con el trabajo del Frente 5.

---

## Diagnóstico de suites históricas 01–08 sin clonar GitHub (2026-10-27)

En esta continuación se verificó que el HEAD de la rama
`feat/detroid-chat-02-capitulos` partía de
`6181ae9b137a59ed571d332619757953b903721f`,
con PR integrador `#262` todavía `DRAFT`.
El contenedor Node local continuaba sin resolver `github.com`
al ejecutar `git ls-remote`; no se intentó activar GitHub Actions
ni consumir runners pagos.

### Ejecución diagnóstica de aserciones del código fuente

Usando el conector GitHub se recuperaron los **archivos TS
originales de los capítulos y sus dossiers editoriales** junto
a la fuente del motor (blob
`c39e8338ec4011bb26877fd21563c11308b58c10`)
y los archivos `tests/detroid-scenarios-batch-01..08.test.mjs`.
Se retiraron mecánicamente las anotaciones TypeScript del
motor y las importaciones de la suite para ejecutar las
**funciones y aserciones reales en V8**, con adaptadores
mínimos de `node:test`, `assert` y `structuredClone`.
No se sustituyeron los objetos `Scenario` ni los dossiers
usados en los casos de capítulos: procedían de sus blobs
de GitHub. La enumeración de rutas por el motor ya había
sido auditada de forma independiente (37,896 rutas,
45,660 efectos activados).

| Suite fuente | Capítulos ensayados | Aserciones ejecutadas y aprobadas | Fallos reales observados |
| --- | --- | ---: | ---: |
| 01 | 2–4 | 15 | 0 |
| 02 | 5–7 | 18 | 0 |
| 03 | 8–10 | 18 | 0 |
| 04 | 11–13 | 18 | 0 |
| 05 | 14–16 | 18 | 0 |
| 06 | 17–19 | 20 | 0 |
| 07 | 20–22 | 20 | 0 |
| 08 | 23–24 | 14 | 0 |
| **Total** | **2–24** | **141** | **0** |

Para estas pruebas, se registraron e invocaron callbacks de
las suites fuente, comprobando decisiones inválidas,
idempotencia, confidencialidad de escenas,
consecuencias diferidas, contratos editoriales y
errores de validación. **No debe denominarse a este
resultado `node --test PASS`: el runtime empleado fue
V8 de la herramienta, con adaptadores de pruebas, no
el proceso oficial de Node.**

### Alcance excluido explícitamente

Cada suite de lote puede incluir pruebas del registro
global de 24 capítulos o de capítulos anteriores.
Al ensayar cada lote individualmente se cargaron sólo
sus escenarios reales y sus dossiers correspondientes.
**Las pruebas que dependían del catálogo global
completo quedaron excluidas, no se marcaron PASS.**
En dos casos, al invocarlas con el catálogo parcial
de diagnóstico, se observó una discrepancia esperada
del *harness*, no un fallo del producto; dichas
pruebas se dejaron fuera del conteo anterior.

Además, se ejecutaron **14/14** aserciones específicas
del lote 08 (ya incluidas en las 141 anteriores) y
**6/6** casos independientes de la suite 11 sobre
semántica de métricas y protección de publicación;
la séptima prueba de la suite 11 exige cargar 24
escenarios reales en un único proceso y quedó pendiente.

### Estado inequívoco de QA

- **Suite 12 oficial ejecutada localmente antes: 9/9 PASS
  con Node v22 y coincidencia de hash.**
- **Suites 01–08: 141 comprobaciones diagnósticas PASS
  en V8, sin conteo de Node oficial.**
- **Suite 11: 6 comprobaciones diagnósticas PASS en V8;
  prueba transversal del catálogo completo pendiente.**
- **Suites 09, 10 y pruebas transversales de 01–11:
  sin ejecución oficial completa.**
- **Node `--test` 01–11, `npm run typecheck` global,
  `npm test`, E2E, bundle Next.js, RLS multiempresa,
  Android y autorización de publicación: PENDIENTES.**
- Ningún candidato 2–24 se conectó al servicio público
  ni se hizo merge/despliegue.

**Traspaso al Frente 6:** la prioridad es obtener
un checkout con dependencias y ejecutar las 12 suites
juntas. Debe registrar el SHA de la rama integrada,
comandos, logs, PASS/FAIL/BLOCKED y errores de
compilación; después verificar permisos de servidor,
borrado de material editorial de bundle cliente,
interpretación de métricas firmadas y aislamiento
multiempresa. **No se certifica un porcentaje global
nuevo**: Detroid permanece en 27% de referencia
y el Frente 2 en 100% de autoría narrativa.

---

## Reconciliación específica con Frente 6 y prevención de retrabajo (2026-10-27)

Se verificó por consulta directa a GitHub el estado real de los
otros frentes, **sin modificarlos**. El PR principal
`#262` permaneció en `DRAFT`, con HEAD de `detroid`
`fd8be3ca651be71040e143ce688a525cc404cf45`.
La rama de integración observada era
`feat/detroid-chat-06-integracion`,
HEAD `c887e158fea1507315d1b719d70140f016e52a84`.
La rama del Frente 2 al iniciar esta reconciliación era
`feat/detroid-chat-02-capitulos`,
HEAD `149fd3278fbab9adba34bbe1b47d57d72ba11da7`.

### Comparación completa de blobs fuente contra Frente 6

Se leyeron los listados `contents/` de GitHub para
ambas ramas y se compararon los **SHA de blob**, no los
nombres ni resúmenes de chat.

| Área | Elementos comparados | Resultado |
| --- | ---: | --- |
| `lib/detroid/scenarios/` | 29 entradas | **28 iguales / 1 desfasada** |
| `lib/detroid/scenarios/editorial-chapters/` | 23 dossiers | **23/23 idénticos** |
| `tests/detroid-scenarios-batch-01..12.test.mjs` | 12 suites | **11 iguales / 1 desfasada** |

La integración ya contiene idénticos los **23 escenarios
02–24**, los **23 dossiers editoriales**, los dos registros
`index.ts` y `editorial.ts`, los contratos de métricas
y las pruebas 01–09, 11 y 12. **No hay que copiar de nuevo
ninguno de estos archivos ni repetir la autoría.**

Únicamente permanecen dos desajustes:

| Archivo | Blob Frente 2, vigente | Blob Frente 6, anterior |
| --- | --- | --- |
| `lib/detroid/scenarios/public-catalog.ts` | `0332c153dc380253606a0d6b6a8533b1f7ebba7b` | `8f7e024f2c74562c86b360c13eac21e190ff44ed` |
| `tests/detroid-scenarios-batch-10.test.mjs` | `ffa6b8cfb203c6f2cf6b062c48e729b2d890f648` | `677c5898f7c751e8503403a817ba41bfe33751a4` |

La diferencia en el primero añade `Object.freeze`
al array y a sus 24 tarjetas, evitando que la UI modifique
accidentalmente `availability='unreleased'` en memoria.
La diferencia en el segundo añade **una prueba** que
rechaza modificaciones a estados y el agregado de tarjetas.
El backend conserva su autorización independiente;
estas defensas **no activan** capítulos ni sustituyen
el control por tenant.

### Instrucciones precisas para el Frente 6

Recomendación de reconciliación limitada a estos **dos commits
de origen** (son posteriores al último contenido 02
copiado en el Frente 6):

```bash
git fetch origin feat/detroid-chat-02-capitulos feat/detroid-chat-06-integracion
git switch feat/detroid-chat-06-integracion
git cherry-pick 7be4c88df7f8286013cdd67918a86368e0bb09a1
git cherry-pick d0a6e19cfc6db67dcb7c45f8e4e4e59642ca6d9e
git status --short
node --test tests/detroid-scenarios-batch-10.test.mjs
```

**Son instrucciones de traspaso, no comandos
ejecutados por este frente.** El Frente 6 es responsable
de inspeccionar posibles conflictos, ejecutar el comando
real en su checkout, comprobar SHA de los dos archivos,
hacer `npm run typecheck`, `npm test`, build y
autorizar cualquier integración posterior. No
`git merge` a `detroid` o `main`, no despliegue.

### Comprobación de interacción con Frente 5

Se inspeccionaron en lectura los archivos de UX ya
presentes en el Frente 6:

- `experience/contracts.ts`: el porcentaje
  `verifiedStageProgress` sólo se calcula si el
  backend suministra `completedSteps`,
  `totalSteps` y `source='authorized_campaign'`,
  con denominador válido; **no se deriva** de
  `risk`, `capacity`, `trust` o `evidence`.
- `professional-widgets.tsx`: el elemento
  `progress` corresponde a ese conteo de pasos.
- `decision-tree.tsx`: los porcentajes vistos
  corresponden al **zoom visual** o a la confianza
  explícita de un comando; los deltas narrativos
  se presentan con signo, no normalizados a
  puntuación laboral.

**No se detectó en esas superficies concretas**
el uso indebido de los cinco saldos narrativos
como porcentajes 0–100. Esto es revisión
de archivos seleccionados, no un examen
exhaustivo de la aplicación ni de bundles.

### Entrega y alcance

- **Dos archivos obsoletos identificados exactamente**;
  resto del contenido autoral clave idéntico entre
  ramas 02 y 06.
- Únicamente se modificó este documento del
  Frente 2; **no se editaron ramas ajenas**.
- Los escenarios siguen `candidate_unwired`,
  salvo el primer capítulo sandbox; pruebas
  end-to-end, Node completo, RLS y seguridad
  de integración quedan bajo responsabilidad
  del Frente 6.
- **Frente 2 autoría: 100%**;
  **Detroid global: 27% histórico no certificado**.

---

## Auditoría de puestos canónicos frente a personajes narrativos (2026-10-27)

**Hallazgo funcional:** los 23 dossiers narrativos tienen
competencias coherentes con `COMPETENCIES`, pero **7 capítulos
mencionan `role.positionKey` que no pertenece al catálogo
actual de 16 posiciones `ROLE_WORKFLOWS`**. El contrato
`ChapterEditorial.role.positionKey` es de tipo `string`,
de modo que el typecheck TypeScript normal no detectaría
por sí solo esta discrepancia. Importa distinguir una
*perspectiva narrativa* de una *posición vendida, formativa
o evaluable de Garciloga*.

### Evidencia contra catálogos reales del repositorio

Se leyeron desde la rama real los archivos
`lib/career-role-workflows.ts` (16 posiciones canónicas),
`lib/competency-matrix.ts` (10 competencias) y los
23 `editorial-chapters/chapter-NN.ts`. Se compararon
todos los `role.positionKey` y todos los
`role.competencyKeys`.

| Capítulos | Identificador no canónico | Interpretación narrativa |
| --- | --- | --- |
| 16, 17, 18, 23 | `operations_manager` | Gestión de operaciones ficticia; no existe ficha canónica aprobada |
| 19, 24 | `individual_professional` | Persona explorando puestos o planificando su desarrollo; no representa un puesto único |
| 21 | `learning_development` | Coordinación de aprendizaje; aún no registrada como posición canónica |

**Resultados:** siete referencias no canónicas,
**ninguna competencia fuera de la matriz**. Los
23 dossiers mantienen sus títulos y `stageId` exactamente
alineados con las ocho etapas de `DETROID_STAGES`
(comprobación directa en lotes 02–09, 10–17 y 18–24).
No se alteró ningún `Scenario`, delta, nodo,
consecuencia diferida o papel en los textos del
caso: las **37,896 rutas** permanecen idénticas.

### Corrección de autoría sin inventar puestos

Se creó el archivo privado editorial
`lib/detroid/scenarios/editorial-chapters/role-references.ts`
con **7 excepciones explícitas** y congeladas mediante
`Object.freeze`. Cada entrada declara
`status='editorial_persona_only'`,
`requiresHumanMapping=true`, número de capítulo,
`positionKey` y explicación. **No es un mapeo, no
agrega posiciones al catálogo, no autoriza intentos,
no emite evidencia ni concede acreditaciones**.

La nueva suite
`tests/detroid-scenarios-batch-13.test.mjs`
contiene **8 pruebas escritas** para vigilar:

1. Orden y cardinalidad de los 23 dossiers.
2. Toda referencia a un puesto no canónico se
   encuentra explícitamente en el registro de excepciones.
3. Las siete excepciones coinciden con el catálogo
   actual y no se pueden editar en runtime.
4. Todas las claves de competencia son oficiales.
5. Ninguna excepción concede puestos, niveles,
   acreditaciones o derechos de acceso.
6. La lista no se importa desde `scenarios/index.ts`
   ni `scenarios/public-catalog.ts`.
7. Se conserva el carácter ficticio y la revisión
   humana con traducciones marcadas como pendientes.
8. `title` y `stageId` coinciden con
   `DETROID_STAGES` en todos los capítulos.

**Estado de verificación:** se ejecutó mediante V8
una comprobación del registro privado con siete entradas
congeladas, cero filtraciones al catálogo de alumno
y cero diferencias de puesto/competencias en las siete
excepciones. Además se compararon todos los 23 dossiers
frente a la estructura editorial oficial. **No se
ejecutó la suite 13 en Node**, debido al bloqueo previo
de red al clonar el checkout privado; se debe
conservar estado `NOT RUN` para su test formal.

Commits:
- `516ab86b80b4b6c8f3c98a74c56114c4a9cc343a`:
  registro privado de excepciones.
- `822eb374d2fba06ff8f27b2286fb989938fdce00`:
  pruebas de identidad, competencias y separación.
- `f834cca0dbd6c5fe962bfa489516d63896cfb01c`:
  prueba de coherencia título/etapa.

### P0 para el Frente 6 y responsables de catálogo

**No vincular automáticamente** ninguna de estas siete
perspectivas narrativas con perfiles formativos,
pasaportes, gemelos de competencias, certificaciones,
asignación de puestos, permisos de empresa o métricas
de desempeño. Antes de habilitar esos enlaces, el
equipo responsable debe decidir para cada una si:

- permanece como **personaje editorial no canónico**
  sin equivalencia profesional;
- se crea formalmente una **nueva posición canónica**,
  con su perfil, descripción, competencias y
  reglas de revisión aprobados;
- se mapea a una **posición existente** con
  evidencia y decisión humana documentada,
  sin inferir aptitud o acreditación.

**No se escogió arbitrariamente ninguna equivalencia.**
El Frente 6, que ya incorporó los 23 capítulos y sus
dossiers de un corte anterior, debe recuperar de este
frente sólo `role-references.ts`, suite 13 y su
documentación, además de los dos cambios de
`public-catalog.ts` y suite 10 ya informados.
La ejecución de las **13 suites** completas y su
integración sin conflictos siguen pendientes.

PR `#262` DRAFT, sin merge ni despliegue. Frente 2
sigue en **100% de autoría narrativa**, pero la
homologación de siete referencias de puesto y las
pruebas completas siguen pendientes; el **27% global**
es un valor histórico de referencia, no un
porcentaje de certificación actualizado.

---

## Contrato de puestos restringido por TypeScript y delta mínimo al Frente 6 (2026-10-27)

Se identificó que `ChapterEditorial.role.positionKey: string`
aceptaba cualquier identificador arbitrario incluso bajo
`tsconfig.json` con `strict: true`; la suite 13
del bloque anterior detectaba siete claves no canónicas
en runtime, pero **TypeScript no impedía agregar una
octava por error editorial**.

### Cambio de tipo controlado

Se actualizó **solo** `lib/detroid/scenarios/types.ts`
para importar el tipo de primera mano
`CareerPositionKey` desde `lib/career-guidance.ts`
e introducir las siguientes uniones:

```ts
export type DetroidEditorialPersonaKey =
  | 'operations_manager'
  | 'individual_professional'
  | 'learning_development';

export type DetroidEditorialRoleKey =
  CareerPositionKey | DetroidEditorialPersonaKey;
```

El campo `ChapterEditorial.role.positionKey` utiliza
ahora `DetroidEditorialRoleKey`, no `string`.
Las tres claves adicionales están expresamente marcadas
como **personajes editoriales, no puestos oficialmente
disponibles**; ninguna permite asignación laboral,
evidencia profesional acreditada, certificación ni
autorización de acceso.

**Revisión de fuente:** `CareerPositionKey` declara
exactamente **16** claves; `ROLE_WORKFLOWS` contiene
las mismas 16, sin faltantes ni extras; las **tres**
`DetroidEditorialPersonaKey` son exactamente las claves
distintas registradas en las siete excepciones de
`editorial-chapters/role-references.ts`. La lectura
previa de los 23 dossiers comprobó que todos utilizan
una de estas **19** claves y únicamente competencias
presentes en la matriz oficial.

**Compromisos importantes:** no se cambió
`lib/career-guidance.ts`, `ROLE_WORKFLOWS`,
`COMPETENCIES`, código de motor, ramas ajenas ni
datos narrativos; este es un cambio de tipado editorial,
no una creación de posiciones en Garciloga.

### Regresión y evidencia

Se añadió un **noveno test** a
`tests/detroid-scenarios-batch-13.test.mjs`.
Comprueba en fuente que `ChapterEditorial` emplea
la unión restringida, que la declaración incluye
exactamente las tres claves editoriales permitidas
y que concuerdan con las siete excepciones existentes.
Además exige que ningún dossier use una clave fuera
del conjunto de 16 posiciones canónicas y tres
personajes.

**Comprobación hecha en el conector GitHub:**
- 16 claves `CareerPositionKey` = 16 claves
  `ROLE_WORKFLOWS`: **MATCH**.
- 3 `DetroidEditorialPersonaKey` = 3 claves
  distintas en las siete excepciones: **MATCH**.
- Campo `positionKey: DetroidEditorialRoleKey`:
  **presente** en fuente.
- Suite 13: **9 casos escritos**. **Aún NO RUN
  en Node**; pendiente `npm run typecheck` global.

Commits:
- `34d9556b703ca660a0a3bf522fb6d631e7ef491c`:
  tipo restringido `DetroidEditorialRoleKey`.
- `c0a85ca2d53eb0334a1a1ba955dfc608471953b7`:
  novena prueba de regresión.

### Delta de integración: ahora exactamente cinco archivos

Comparación por SHA de blob con el HEAD observado de
`feat/detroid-chat-06-integracion`:
`c887e158fea1507315d1b719d70140f016e52a84`.

| Archivo | Frente 2 | Frente 6 |
| --- | --- | --- |
| `lib/detroid/scenarios/public-catalog.ts` | `0332c153dc380253606a0d6b6a8533b1f7ebba7b` | `8f7e024f2c74562c86b360c13eac21e190ff44ed` |
| `lib/detroid/scenarios/types.ts` | `881be8495caf1f7df7a1cdee4d86ae00944a4a29` | `dab715a3cdb0d557e71337585eb26b4def2fdd6a` |
| `lib/detroid/scenarios/editorial-chapters/role-references.ts` | `6e3df7dce595a96aef512bd16ba80b8afd951255` | **Ausente** |
| `tests/detroid-scenarios-batch-10.test.mjs` | `ffa6b8cfb203c6f2cf6b062c48e729b2d890f648` | `677c5898f7c751e8503403a817ba41bfe33751a4` |
| `tests/detroid-scenarios-batch-13.test.mjs` | `2d1490b7287d99d695a815da0d176bec2d0e14dc` | **Ausente** |

El Frente 6 conserva los otros 23 escenarios,
23 dossiers y registros editoriales y públicos
sin necesidad de reescribirlos. **Instrucciones
propuestas para el integrador, no ejecutadas
por el Frente 2**:

```bash
git fetch origin feat/detroid-chat-02-capitulos feat/detroid-chat-06-integracion
git switch feat/detroid-chat-06-integracion
git restore --source=origin/feat/detroid-chat-02-capitulos -- \
  lib/detroid/scenarios/public-catalog.ts \
  lib/detroid/scenarios/types.ts \
  lib/detroid/scenarios/editorial-chapters/role-references.ts \
  tests/detroid-scenarios-batch-10.test.mjs \
  tests/detroid-scenarios-batch-13.test.mjs
git diff --check
node --experimental-strip-types --test \
  tests/detroid-scenarios-batch-10.test.mjs \
  tests/detroid-scenarios-batch-13.test.mjs
npm run typecheck
```

Si los tests y el typecheck pasan, el integrador
deberá registrar SHA, logs y resultados antes de
concluir el merge **interno de su propia rama**;
de ninguna manera hacer merge a `detroid` o `main`
ni desplegar. Cualquier nueva posición canónica
requiere decisión humana e incorporación explícita
al catálogo, no un alias automático.

**Frente 2:** 24/24 capítulos escritos y 13 suites
narrativas disponibles, sin resultados certificados
de las suites 01–11 y 13 en Node. **Detroid global:
27% histórico, sin actualización por cantidad de
commits.** PR #262 DRAFT, producción sin cambios.

### Aclaración de ejecución Node 22.16 y test runner

Se inspeccionó el `package.json` original:
`npm test` ejecuta `node --test tests/*.test.mjs`
sin flag adicional. En el entorno disponible
**Node v22.16.0** se ejecutó una prueba mínima
de `import './probe.ts'` con un archivo TS:

- `node probe.mjs` → `ERR_UNKNOWN_FILE_EXTENSION ".ts"`.
- `node --experimental-strip-types probe.mjs` → **PASS**.

Se trata de un requisito de configuración del runner,
**no de un bug narrativo**. Para ejecutar las suites que
importan `.ts` en ese Node 22.16, el Frente 6 debe
utilizar `node --experimental-strip-types --test
tests/detroid-scenarios-batch-*.test.mjs` o bien
`NODE_OPTIONS=--experimental-strip-types npm test`.
También puede optar por una versión de Node/configuración
que soporte adecuadamente la importación TypeScript.
La ejecución TypeScript real debe seguir con
`npm run typecheck` aparte; strip-types no valida tipos.

**No se editó `package.json` porque pertenece a la
integración maestra y queda fuera del Frente 2.** Esta
aclaración evita un falso `FAIL` causado únicamente por
la extensión de archivo.

---

## Refuerzo de compilación y corrección real de suite 13 (2026-10-27)

Continuación enfocada en cerrar una debilidad pendiente del contrato
de puestos sin alterar escenarios narrativos, contenido ni rutas.

### Aserciones evaluadas por TypeScript, no sólo por regex

Se creó `lib/detroid/scenarios/editorial-role-typecheck.ts`,
un módulo de **tipos solamente** que importa con `import type`
los catálogos de roles, `ChapterEditorial` y el tipo literal
del registro de excepciones. Contiene ocho aserciones
`Assert<IsEqual<...>>` cuyo objetivo es que el
`npm run typecheck` de Garciloga **falle** si:

1. Las claves de `ROLE_WORKFLOWS` dejan de ser
   exactamente `CareerPositionKey`.
2. El identificador de rol narrativo o de personaje se
   amplía inadvertidamente a `string`.
3. Las tres categorías editoriales autorizadas por
   contrato dejan de ser exactamente
   `operations_manager`, `individual_professional`,
   `learning_development`.
4. Una de ellas pasa a formar parte de los puestos
   canónicos sin revisión editorial y de catálogo.
5. `ChapterEditorial.role.positionKey` deja de usar
   el tipo restringido.
6. Las claves de `DETROID_EDITORIAL_ROLE_EXCEPTIONS`
   se separan de la unión de personajes narrativos.

La evaluación es en tiempo de **compilación**, sin
código runtime, importaciones de datos, concesiones
de puestos, puntuaciones de competencias ni
nuevos endpoints. Las aserciones se incluirán en
la comprobación global porque `tsconfig.json`
incluye `**/*.ts`. El resultado final de `tsc`
**NO RUN**: el runner completo del repositorio
no está disponible desde el contenedor aislado.

Commits:
- `8970c9f48d9288704334e5326444e2316f778ae5`:
  ocho aserciones de compilación en archivo nuevo.
- `69a75a5b4d15d7f457870c82feeb65e641323589`:
  décima prueba de la suite 13, para detectar
  que exista el contrato y permanezca fuera de
  los imports runtime públicos.

### Fallo localizado, reparado y vuelto a comprobar

Al ejecutar **el callback real de la nueva décima
prueba de la suite 13** mediante el entorno diagnóstico
V8, se detectó **FAIL genuino en el código del test**:
dos expresiones regulares contenían barras invertidas
dobles en su sintaxis literal
(`\\b` en vez de `\b`).
Esa prueba interpretaba falsamente las
importaciones `import type` como importaciones
ejecutables. Se corrigieron las expresiones
en la fuente de la suite 13, sin cambiar el contrato
de tipos ni relajar la política.

- Commit reparación:
  `c237ce36bd91adfb539f4ad3649df871dc686980`.
- SHA actual blob suite 13:
  `db5939096befa746ecedaa0f2fab4dd99912fe29`.
- Segunda ejecución del mismo callback bajo V8:
  **PASS 1/1**, 8 aserciones de compilación
  localizadas y cero importaciones runtime en el
  módulo examinado. **No afirmar suite 13 Node PASS**:
  siguen sin ejecutarse oficialmente sus diez casos.

### Estado exacto de la discrepancia con integración

Se leyeron por SHA de GitHub **seis archivos concretos**
en la rama fuente Frente 2 y en
`feat/detroid-chat-06-integracion`, en su
HEAD observado `c887e158fea1507315d1b719d70140f016e52a84`.

| Archivo específico a reconciliar en Frente 6 | Blob SHA en Frente 2 | Estado Frente 6 |
| --- | --- | --- |
| `lib/detroid/scenarios/public-catalog.ts` | `0332c153dc380253606a0d6b6a8533b1f7ebba7b` | Copia anterior |
| `lib/detroid/scenarios/types.ts` | `881be8495caf1f7df7a1cdee4d86ae00944a4a29` | Copia anterior |
| `lib/detroid/scenarios/editorial-chapters/role-references.ts` | `6e3df7dce595a96aef512bd16ba80b8afd951255` | No existe |
| `lib/detroid/scenarios/editorial-role-typecheck.ts` | `c2890aeace06d9c80ecf2c7c2cec07522eca12b4` | No existe |
| `tests/detroid-scenarios-batch-10.test.mjs` | `ffa6b8cfb203c6f2cf6b062c48e729b2d890f648` | Copia anterior |
| `tests/detroid-scenarios-batch-13.test.mjs` | `db5939096befa746ecedaa0f2fab4dd99912fe29` | No existe |

**Propuesta de traspaso para Frente 6 (NO EJECUTADA):**

```bash
git fetch origin feat/detroid-chat-02-capitulos feat/detroid-chat-06-integracion
git switch feat/detroid-chat-06-integracion
git restore --source=origin/feat/detroid-chat-02-capitulos -- \
  lib/detroid/scenarios/public-catalog.ts \
  lib/detroid/scenarios/types.ts \
  lib/detroid/scenarios/editorial-chapters/role-references.ts \
  lib/detroid/scenarios/editorial-role-typecheck.ts \
  tests/detroid-scenarios-batch-10.test.mjs \
  tests/detroid-scenarios-batch-13.test.mjs
git diff --check
node --experimental-strip-types --test \
  tests/detroid-scenarios-batch-10.test.mjs \
  tests/detroid-scenarios-batch-13.test.mjs
npm run typecheck
```

No copiar otra vez capítulos 02–24 ni dossiers 02–24:
ya habían sido comparados idénticos por SHA de blob
contra Frente 6 en la auditoría precedente. Después
de los resultados focales, Frente 6 deberá ejecutar
las trece suites y su QA completa, validar el bundle
y la autorización real antes de cualquier promoción.

**No hay ejecución de `npm run typecheck` global,**
ni CI/Node de las suites 01–11 y 13; sólo la suite
12 tiene PASS local Node anterior. Sin cambios en
`detroid`, `main`, PR #262, Stripe, Supabase
remoto o producción. Autoría Frente 2 100%;
Detroid global 27% de referencia no recertificado.

---

## QA real de TypeScript aislado y pruebas de mutación (2026-10-27)

### Corrección de la brecha de evidencia anterior

El acceso DNS del contenedor al checkout GitHub privado
continúa bloqueado (`git ls-remote`: `Could not resolve
host: github.com`). **No se ejecutó** el
`npm run typecheck` integral del proyecto, ni una suite
de integración con Supabase o servidor.

Sí se logró **ejecutar TypeScript 5.8.3 real** sobre los
tres archivos originales relevantes para la política
editorial. Fueron copiados al entorno de prueba aislado,
y sus hashes calculados mediante `git hash-object`
coincidieron exactamente con los blobs del Frente 2:

| Archivo original | SHA de blob confirmado en GitHub y local |
| --- | --- |
| `lib/detroid/scenarios/editorial-role-typecheck.ts` | `c2890aeace06d9c80ecf2c7c2cec07522eca12b4` |
| `lib/detroid/scenarios/types.ts` | `881be8495caf1f7df7a1cdee4d86ae00944a4a29` |
| `lib/detroid/scenarios/editorial-chapters/role-references.ts` | `6e3df7dce595a96aef512bd16ba80b8afd951255` |

Las dependencias externas `CareerPositionKey`,
`ROLE_WORKFLOWS`, `CompetencyKey` y `Scenario`
se declararon como **stubs tipados exclusivamente
para la prueba aislada**. El conjunto de 16 claves de
puestos y 10 claves de competencia provino de la
lectura anterior de los catálogos reales del repositorio,
pero **los cuerpos ejecutables completos de esos módulos
NO estuvieron presentes**.

Comando que sí se ejecutó en contenedor real:

```bash
tsc --strict --noEmit --target ES2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions --skipLibCheck \
  lib/detroid/scenarios/editorial-role-typecheck.ts negative.ts
```

**PASS sin errores**, incluyendo tres pruebas
`@ts-expect-error` que exigían rechazar identificadores
de trabajo o de personaje inventados. El archivo
`negative.ts` fue **sólo fixture local temporal**:
no se incorporó al repositorio.

### Cuatro pruebas de mutación de la política

Se alteraron **sólo copias locales temporales** y
se ejecutó de nuevo el compilador con el guard
editorial original. En los cuatro intentos hubo
errores del compilador (rechazo esperado):

| Mutación probada | Resultado tsc aislado |
| --- | --- |
| Ampliar `ChapterEditorial.role.positionKey` a `string` | RECHAZADA (1 error) |
| Añadir personaje `invented_role` a la unión | RECHAZADA (2 errores) |
| Excluir `developer` del conjunto de roles canónicos del fixture | RECHAZADA (1 error) |
| Cambiar la clave `learning_development` por `customer_success` en un registro editorial | RECHAZADA (1 error) |

Después se restauraron todas las copias locales;
`tsc` volvió a **PASS** y se reconfirmaron los
**tres SHA originales**. Esta evidencia demuestra
que las aserciones detectan las mutaciones ensayadas
en el entorno tipado aislado. **No** demuestra que
el repositorio completo compile o que se hayan
ejecutado los tests Node 01–11 y 13.

### Otras comprobaciones de esta continuación

- La suite fuente
  `tests/detroid-scenarios-batch-10.test.mjs`
  se ejecutó en V8, con un adaptador mínimo de
  `test` y `assert`, sobre las ocho etapas y
  el catálogo original recuperado por GitHub:
  **6/6 callbacks PASS**, incluidas mutaciones
  prohibidas en `Object.freeze`. No es Node CI.
- Se recuperaron todas las **13 suites escritas**
  en GitHub y se verificó que su código JavaScript
  restante tiene **sintaxis válida 13/13** tras
  omitir los imports ESM para el análisis.
  Se contaron **109 llamadas textuales**
  `test(` en fuente; no confundirlas con el
  total dinámico de casos ejecutados.
- En la última comparación de GitHub, la rama
  06 mantenía **seis archivos** del Frente 2
  ausentes o antiguos:
  `public-catalog.ts`, `types.ts`,
  `editorial-chapters/role-references.ts`,
  `editorial-role-typecheck.ts`,
  `batch-10.test.mjs` y `batch-13.test.mjs`.
  Sin cambio autorizado sobre esa rama.

### Handoff y criterios de cierre

El Frente 6 debe recuperar esos seis archivos,
ejecutar `node --experimental-strip-types --test
tests/detroid-scenarios-batch-*.test.mjs`
y **`npm run typecheck` completo en checkout real
con dependencias**, registrar SHA, logs de
PASS/FAIL y corregir los errores reales. Después
debe revisar build, privacidad de bundle, controles
de acceso multiempresa/RLS y autorización de
publicación. No se ha dado permiso para publicar
capítulos 2–24. Los personajes no canónicos
no son puestos asignables.

**Frente 2: 24/24 capítulos con autoría cerrada.**
**Detroid global: 27% histórico de referencia,
sin actualización certificada.** PR #262 DRAFT,
sin merge ni despliegue; `main`, producción,
Stripe y Supabase remoto intactos.

---

## Protección runtime del inventario privado y lotes de escenarios (2026-10-27)

### Defecto comprobado antes de la corrección

`scenarios/index.ts` declaraba arrays de escenarios
como `readonly Scenario[]` y tarjetas de inventario
con `as const`, pero **ninguno era inmutable en
runtime**. Evaluando el código original del módulo
obtenido desde GitHub (blob
`7373ed3da5d93a2812ff4b86b123cd1806abf979`)
en V8 con 24 escenarios `mock` sólo para resolver
sus importaciones, se confirmó:

- `Object.isFrozen(DETROID_CHAPTER_INVENTORY) === false`.
- `Object.isFrozen(DETROID_CHAPTER_INVENTORY[1]) === false`.
- `Object.isFrozen(DETROID_AUTHORED_SCENARIOS) === false`.
- `Object.isFrozen(DETROID_BATCH_01_SCENARIOS) === false`.
- La asignación `DETROID_CHAPTER_INVENTORY[1].state =
  'active_sandbox'` **se aceptaba**.
- `DETROID_BATCH_01_SCENARIOS.push(...)` **se aceptaba**.

Esto no daba acceso al servidor, que debe aplicar
autorización propia, pero permitía modificar por
accidente el inventario **editorial/de presentación**
compartido por módulos y dejar de reflejar el estado
`candidate_unwired` de capítulos inéditos.

### Corrección acotada sin tocar motor ni narrativas

Commit
`37a8c37fa54aca567972fdd6871a0bfe8487ebbb`.

Se modificó exclusivamente
`lib/detroid/scenarios/index.ts`:

- Los ocho arrays `DETROID_BATCH_01..08_SCENARIOS`
  se crean con `Object.freeze`.
- `DETROID_AUTHORED_SCENARIOS` también se
  congela para impedir alteraciones de miembros.
- `DETROID_CHAPTER_INVENTORY` y **cada una de
  sus 24 tarjetas** se crean congeladas.
- Se preserva el shape y el orden originales,
  **1 `active_sandbox` y 23 `candidate_unwired`**.
  No se cambió ningún objeto `Scenario`,
  nodo, elección, delta ni consecuencia.

El congelamiento de arrays es **superficial**:
no se pretende convertir los árboles internos
de los escenarios en objetos profundamente
inmutables. Tampoco es una barrera de
autorización; el servidor debe impedir por
separado ejecutar los candidatos 02–24.

Commit
`7e84f20b622ab5c7edd0097ec84be5f4b23ac4a5`.

Se añadieron dos pruebas a
`tests/detroid-scenarios-batch-10.test.mjs`
(ahora **ocho casos escritos**), verificando
que el inventario y sus 24 tarjetas, las ocho
listas de capítulos y el índice combinado son
inmutables, y que cambiar `state`, sustituir
`scenarioId` o insertar capítulos causa
`TypeError` en runtime.

### Comprobaciones posteriores reales, delimitadas

Se recuperaron vía conector GitHub la fuente
actual del índice (blob
`98ef7a0958dcaa973cd0a40db134dc3a03b5fea4`),
el catálogo público original, las etapas
`DETROID_STAGES` y la suite 10 (blob
`c7e5094d2c4f5fa08becb55c6350b46cb10f7ede`).

Se ejecutaron en V8 las **ocho funciones de
test reales** de la suite 10, con adaptadores
mínimos de `node:test` y `assert`, usando
**marcadores ficticios para los objetos de
escenarios importados por el índice**:
**PASS 8/8, FAIL 0**. Se comprobaron estado
del inventario, congelamiento, orden y forma
del catálogo público y ausencia de datos
privados en el catálogo.

Para descartar una regresión de la lógica
real, se hizo además una reproducción
independiente del **capítulo 02 original**
(blob
`8c06197c21071bf4350a981acf757252b8f3c547`)
mediante `validateScenario` y `replay` del
motor original (blob
`c39e8338ec4011bb26877fd21563c11308b58c10`).
Fue incluido como segundo miembro del índice
congelado y se recorrieron sus **132 rutas**
con dos desenlaces y **124 activaciones de
efectos diferidos**: PASS, cero errores,
cero efectos pendientes al terminar.
Los restantes capítulos para resolver el
índice V8 fueron `mock`, **no** se atribuye
a esta prueba una ejecución completa de 24
escenarios ni de Node.

Se comprobó además que las suites originales
01–13 mantienen sintaxis JavaScript válida
en la auditoría precedente; la suite 10
tiene ahora dos casos nuevos que **NO
se han ejecutado en Node**. Sigue pendiente
`npm run typecheck` del repositorio completo.

### Diferencia exacta con Frente 6: siete archivos

En la última lectura, la rama
`feat/detroid-chat-06-integracion` seguía en
`c887e158fea1507315d1b719d70140f016e52a84`.
La reconciliación ya documentada comprende
seis archivos; al actualizar el índice y suite
10, la lista exacta pendiente es ahora:

| Archivo | SHA blob vigente Frente 2 | Estado Frente 6 |
| --- | --- | --- |
| `lib/detroid/scenarios/index.ts` | `98ef7a0958dcaa973cd0a40db134dc3a03b5fea4` | Copia anterior |
| `lib/detroid/scenarios/public-catalog.ts` | `0332c153dc380253606a0d6b6a8533b1f7ebba7b` | Copia anterior |
| `lib/detroid/scenarios/types.ts` | `881be8495caf1f7df7a1cdee4d86ae00944a4a29` | Copia anterior |
| `lib/detroid/scenarios/editorial-chapters/role-references.ts` | `6e3df7dce595a96aef512bd16ba80b8afd951255` | Ausente |
| `lib/detroid/scenarios/editorial-role-typecheck.ts` | `c2890aeace06d9c80ecf2c7c2cec07522eca12b4` | Ausente |
| `tests/detroid-scenarios-batch-10.test.mjs` | `c7e5094d2c4f5fa08becb55c6350b46cb10f7ede` | Copia anterior |
| `tests/detroid-scenarios-batch-13.test.mjs` | `db5939096befa746ecedaa0f2fab4dd99912fe29` | Ausente |

**Traspaso sugerido, NO ejecutado:**

```bash
git fetch origin feat/detroid-chat-02-capitulos feat/detroid-chat-06-integracion
git switch feat/detroid-chat-06-integracion
git restore --source=origin/feat/detroid-chat-02-capitulos -- \
  lib/detroid/scenarios/index.ts \
  lib/detroid/scenarios/public-catalog.ts \
  lib/detroid/scenarios/types.ts \
  lib/detroid/scenarios/editorial-chapters/role-references.ts \
  lib/detroid/scenarios/editorial-role-typecheck.ts \
  tests/detroid-scenarios-batch-10.test.mjs \
  tests/detroid-scenarios-batch-13.test.mjs
git diff --check
node --experimental-strip-types --test tests/detroid-scenarios-batch-*.test.mjs
npm run typecheck
```

Antes de cualquier promoción, Frente 6 deberá
confirmar SHA de ambos árboles y ejecutar
`npm test`, typecheck, build, aislamiento
de tenant/RLS, autorización de escenarios,
cifrado/privacidad y navegador E2E en
checkout con dependencias. **No despliegue
ni merge a `detroid` o `main`.**

**Frente 2 narrativas: 24/24 escritas;
Detroid global: 27% histórico de referencia,
sin nueva certificación.** PR #262 DRAFT,
producción, Stripe y Supabase remoto intactos.
