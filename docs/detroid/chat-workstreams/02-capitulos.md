# Garciloga · Detroid · Frente 2 — capítulos (lote 01)

Fecha: 2026-10-26. PR integrador **#262** (`detroid`, DRAFT). Rama de autoría: `feat/detroid-chat-02-capitulos`.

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
| 05 | Diagnosticar | Hipótesis alternativas | Estructura editorial, sin código jugable |
| 06 | Diagnosticar | Comprobar el diagnóstico | Estructura editorial, sin código jugable |
| 07 | Priorizar | Impacto y urgencia | Estructura editorial, sin código jugable |
| 08 | Priorizar | Capacidad y compromisos | Estructura editorial, sin código jugable |
| 09 | Priorizar | Plan defendible | Estructura editorial, sin código jugable |
| 10 | Ejecutar | Preparar la solución | Estructura editorial, sin código jugable |
| 11 | Ejecutar | Entregar con calidad | Estructura editorial, sin código jugable |
| 12 | Ejecutar | Verificar resultados | Estructura editorial, sin código jugable |
| 13 | Coordinar | Dependencias | Estructura editorial, sin código jugable |
| 14 | Coordinar | Negociar alcance | Estructura editorial, sin código jugable |
| 15 | Coordinar | Comunicar acuerdos | Estructura editorial, sin código jugable |
| 16 | Afrontar consecuencias | Identificar impactos | Estructura editorial, sin código jugable |
| 17 | Afrontar consecuencias | Recuperar la situación | Estructura editorial, sin código jugable |
| 18 | Afrontar consecuencias | Cambiar el proceso | Estructura editorial, sin código jugable |
| 19 | Explorar puestos | Intereses y evidencia | Estructura editorial, sin código jugable |
| 20 | Explorar puestos | Caso puente | Estructura editorial, sin código jugable |
| 21 | Explorar puestos | Revisar la exploración | Estructura editorial, sin código jugable |
| 22 | Integrar y demostrar | Proyecto integrador | Estructura editorial, sin código jugable |
| 23 | Integrar y demostrar | Caso nuevo | Estructura editorial, sin código jugable |
| 24 | Integrar y demostrar | Plan de desarrollo | Estructura editorial, sin código jugable |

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
