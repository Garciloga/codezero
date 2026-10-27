# Garciloga · Detroid · Frente 1 — motor y causalidad

## Aislamiento y punto de partida

- Repositorio: `Garciloga/codezero`.
- PR central: [#262](https://github.com/Garciloga/codezero/pull/262), **DRAFT**, rama protegida de trabajo `detroid`. No se hacen commits directos a ella.
- HEAD inicial exacto de `detroid`: `fd8be3ca651be71040e143ce688a525cc404cf45`.
- Rama exclusiva: `feat/detroid-chat-01-motor`, creada desde ese HEAD.
- Alcance del frente: exclusivamente nuevos módulos de `lib/detroid/`, sus pruebas `tests/detroid-*.test.mjs` y este diario. Sin modificaciones de API, UI, React, SQL, matriz, narrativa, producción, Stripe o Supabase remoto.
- Estado: candidato sin merge ni despliegue. Se han preparado cambios incrementales, no se afirma integración de producto.

## Revisión del código heredado (antes de escribir)

| Archivo | Comportamiento constatado | Decisión antduplicado |
| --- | --- | --- |
| `engine.ts` | Validación de escenario DAG; decisiones con idempotencia por `requestId`; `replay` determinista; eventos `before/after/triggered`; pendientes diferidos | Reutilizar `replay`. No cambiar puntuaciones, estado ni contratos |
| `saved-comparison.ts` | Ya compara dos intentos distintos, terminados, misma identidad/versión; alinea elecciones por nodo, métricas y asistencia sin ganador ni evaluación | Mantener intacto; incorporar diferencias descriptivas en bloque posterior, sin segundo comparador paralelo |
| `retrospective.ts` | `journey`, `debrief` y `explore` muestran trayecto recorrido y efectos observados con origen, sin persistir bifurcaciones | Complementar con trazabilidad causal reutilizable, sin copiar `explore` |
| `attempt-service.ts` | `load` exige actor activo, acceso a intento y escenario; autorización de un único intento y CAS de escrituras | Futuro comparador debe autorizar **ambos** intentos y revisar revisiones/política; no editar aquí en este bloque |
| `campaign.ts` | Primer escenario determinista con efecto diferido `request/promise → review` | Solo fixture de pruebas; no cambiar texto ni reglas |
| Pruebas existentes | `detroid-saved-comparison.test.mjs`, `detroid-retrospective.test.mjs`, `detroid-engine.test.mjs`, `detroid-attempt-service.test.mjs` | Reutilizar sus expectativas como contratos, sin atribuir su estado histórico al nuevo bloque |

## Bloque 1 — consecuencias y relaciones causales observadas

**Archivos nuevos:**

- `lib/detroid/causal-analysis.ts`: `analyzeObservedConsequences(scenario, commands)` reconstruye un intento terminado. Proyecta efectos inmediatos, efectos diferidos que sí se activaron, decisión de origen, nodo/secuencia observados, delta y delta acumulado por métrica. El campo `verification:'scenario_rule_replay'` indica exclusivamente causalidad declarada en el escenario y verificada contra replay, no inferencia empírica.
- `tests/detroid-causal-analysis.test.mjs`: siete pruebas para atribución diferida, supresión de ramas/efectos no observados, idempotencia, historiales inválidos/incompletos, determinismo e inmutabilidad, recorrido exhaustivo de rutas y límites numéricos.

**Commits verificables de la rama:**

1. `595036349666630e7d87f9873509c859ef8827fd` — `feat(detroid): attribute observed scenario effects by replay`.
2. `4a801a4714123e4497b39acfc7c0c3bfb77a4b3d` — `test(detroid): cover deterministic observed causal attribution`.

**Garantías y límites:**

- Función pura: no consulta repositorios, no escribe intentos y no concede competencias ni certificación.
- Se incluyen solo elecciones ejecutadas; no publica `pending`, reglas sin activar, nodos alternativos, `requestId` ni rúbricas.
- Consecuencias acumuladas: diferencia finita entre métricas observadas tras cada paso e iniciales; se rechaza `CAUSAL_OVERFLOW` si excede representación numérica, incluso si replay terminó con valores finitos.
- Cada link diferido valida causa, índice de regla y nodo de observación contra el escenario. Solo atribución **interna a la simulación**, nunca prueba causal externa.
- Se conserva salida serializable en JSON para futuro contrato de web/Android. No se exponen escenarios íntegros.
- No se ha conectado al servicio: cualquier consumidora futura debe primero autenticar y autorizar ambos intentos, confirmar misma versión y revisiones esperadas, y negar por defecto cuando falte política.

## Evidencia de pruebas de este bloque

| Verificación | Estado | Alcance exacto |
| --- | --- | --- |
| `node --experimental-strip-types --test tests/detroid-causal-analysis.test.mjs` | **PASS 7/7** | Ejecutado en copia local aislada del código nuevo más `engine.ts` y `FIRST_CHAPTER` reproducidos desde archivos inspeccionados; no es ejecución en checkout completo del repo |
| `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-analysis.ts` | **PASS** | Solo módulo nuevo y dependencias directas de la copia aislada |
| Pruebas del comparador heredado y regresión Detroid en checkout real | **NOT RUN** | No hay clon conectado del repositorio en el entorno de ejecución |
| `npm run typecheck`, build Next, CI del commit nuevo | **NOT RUN** | Sin `node_modules` ni checkout completo verificado; no atribuir ejecuciones pasadas |
| Concurrencia y permiso denegado del futuro servicio de dos intentos | **NOT RUN** | Servicio todavía no implementado; son pruebas obligatorias del siguiente bloque |

El primer intento local de `node --test` sin bandera falló por `ERR_UNKNOWN_FILE_EXTENSION .ts` con Node 22.16.0. La ejecución posterior con `--experimental-strip-types` sí pasó; no ocultar el problema de configuración del runner. No se ejecutaron pruebas contra Supabase remoto.

## Preparación y pasos siguientes

- **Estado para integración:** pendiente. Contrato puro disponible en rama aislada y pruebas locales limitadas; falta QA del repositorio, autorización de ambos intentos y adaptador de presentación.
- **Siguiente bloque propuesto, solo al recibir CONTINÚA:** extender de forma aditiva `saved-comparison.ts` con diferencias explícitas de justificación, confianza y secuencia; comparación causal por rutas; clasificación descriptiva de incertidumbre sin umbrales de competencia. Después construir servicio candidato de autorización dual con revisiones, política deny-by-default y pruebas de concurrencia/acceso denegado. Sin tocar APIs ni archivos de otros frentes.
- **Porcentaje base Detroid:** **27% conservado**, no se incrementa sin validación del conjunto. Alcance ampliado **N/D**. Ningún epic nuevo se declara completo.


## Bloque 2 — diferencias descriptivas y autorización dual (2026-10-27)

**Base congelada:** `fd8be3ca651be71040e143ce688a525cc404cf45`. Se continuó exclusivamente en `feat/detroid-chat-01-motor`, sin escribir a `detroid` ni a `main`.

### Implementación

1. `lib/detroid/saved-comparison.ts` (extensión aditiva del comparador existente):
   - Mantiene el mismo `compareSavedAttempts`, entrada, identidad de salida, filas por nodo, métricas, conteos y banderas conservadoras.
   - Añade `presence`, `reasonChanged`, `confidenceDifference` (derecha menos izquierda, confianza autodeclarada), `sequenceDifference` (derecha menos izquierda). Campos de diferencia son `null` cuando un nodo no se visitó en ambos intentos. No usa LLM para juzgar la semántica del texto.
   - Para decisiones ejecutadas, agrega `leftConsequences` y `rightConsequences`: delta inmediato, diferidos **observados** atribuidos a la decisión de origen, acumulado **desde el inicio** (no atribuible individualmente a ese paso), y señales estrictamente descriptivas `multi_metric_impact`, `mixed_signed_effects`, `observed_deferred_effect`.
   - `mixed_signed_effects` describe signos aritméticos opuestos entre impactos de un mismo origen. No convierte signos en juicios de bondad, ganador, competencia, causalidad externa o pronósticos.
   - Declaraciones explícitas `confidenceIsSelfReported`, `causalBasis:'scenario_rule_replay'`, `outcomesAreSimulated`. No evidencia independiente, certificación ni revelación de rutas que ninguna de las dos personas recorrió.
   - Reutiliza `analyzeObservedConsequences` del bloque 1; no crea un motor causal competidor ni altera `engine.ts` o `retrospective.ts`.
2. `lib/detroid/saved-comparison-service.ts` (candidato servidor sin ruta pública):
   - Entrada **solo** IDs de dos intentos y revisiones esperadas. Actor procede de sesión verificada por adaptador, nunca de JSON cliente.
   - Exige actor activo, ambos registros personales propios (`ownerId` y `organizationId:null`), autorización viva `access.read` de **ambos**, igualdad de escenario/versión, revisiones exactas y permiso `allowSavedComparison` confiable; política ausente = denegada.
   - Antes de entregar el cálculo hace una segunda lectura y comprobación de permisos, identidad, revisiones y equivalencia exacta de snapshots; revalida también la política al final. No persiste ni actualiza intentos.
   - Errores contractuales: `INVALID_COMPARISON`, `FORBIDDEN`, `NOT_FOUND`, `REVISION_CONFLICT`, `COMPARISON_VERSION_MISMATCH`, `COMPARISON_FORBIDDEN`, `SCENARIO_UNAVAILABLE`, `ATTEMPT_NOT_FINISHED`.
   - Sin garantías de atomicidad multi-lectura: el adaptador real deberá consultar bajo **snapshot transaccional**, mantener aislamiento/RLS en base de datos y devolver respuesta `no-store`. La relectura sola **no** elimina todas las carreras TOCTOU.
3. Pruebas nuevas en `tests/detroid-comparison-signals.test.mjs` y `tests/detroid-saved-comparison-service.test.mjs`; no se modificaron las pruebas legadas.

### Commits de este bloque

- `817fcb43a50c8508a12cec72f6aae9b816079bad` — datos por nodo y señales causales.
- `ffa236a36843fcc5ca00f55986ff49cf5905f8ee` — servicio candidato dual de comparación.
- `9d7635146bb4e6f6b849efb85699b321328bf418` — pruebas de señales y compatibilidad.
- `9d0952df6a7e357c08238fbcd9b2c2ea164fb6b5` — pruebas de autorización, idempotencia y concurrencia.
- `26d4aa1e9992079ebf59f1e20c2370b19fde15f7` — nueva comprobación final de política.
- `af75a1b54f0dcd4976ac3333180791af39363cba` — prueba de revocación tardía.

### QA de bloque 2 — alcance exacto

- **PASS 31/31**: `node --experimental-strip-types --test tests/detroid-saved-comparison.test.mjs tests/detroid-causal-analysis.test.mjs tests/detroid-comparison-signals.test.mjs tests/detroid-saved-comparison-service.test.mjs` en **copia local aislada** de los módulos relevantes. Incluye **ocho pruebas heredadas copiadas desde el repo**, siete del bloque anterior y dieciséis nuevas del bloque actual (6 + 10). El `FIRST_CHAPTER` de la copia contiene el escenario inspeccionado; el stub local de tipos de `attempt-service.ts` reproduce solo las firmas referenciadas, no un checkout completo.
- **PASS focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-analysis.ts lib/detroid/saved-comparison.ts lib/detroid/saved-comparison-service.ts` en dicha copia.
- **NOT RUN**: `npm run typecheck` integral, `npm run build`, regresión de todo Detroid en checkout completo, tests HTTP/PostgreSQL/RLS en Supabase, CI de estos commits y navegador/Android. Ninguna prueba heredada previamente aprobada fuera de esta ejecución se atribuye al bloque.
- Casos cubiertos: replay e idempotencia, desalineación de secuencias por ramificación, revisión incompatible, casos/versiones incompatibles, intento incompleto, no filtración de nodos futuros, efectos diferidos observados, overflow causal previo, pruebas por pares de rutas terminadas, inmutabilidad, denegaciones de ambos intentos, falta de política, revocación de acceso/política, cambio de revisión o contenido durante carrera, comparaciones simultáneas de solo lectura.
- Las pruebas locales no establecen calidad del adaptador productivo, ni certifican auth/JWT, RLS o controles multiempresa.

### Contrato recomendado al integrador (no implementar aquí)

- Módulo puro: `compareSavedAttempts(scenario, left, right)`. Solo para dos intentos terminados y autorizados previamente.
- Servicio candidato: `savedComparisonService(deps).compare(actor, {leftId,rightId,expectedLeftRevision,expectedRightRevision})`.
- `deps.allowSavedComparison` debe implementarse con política server-side y negar por defecto. La ruta futura debe autenticarse, usar lectura transaccional, RLS, `Cache-Control: no-store` y hacer comprobación de errores sin divulgar IDs de terceros.
- Web y Android pueden consumir `DecisionComparison` y `ObservedDecisionConsequences`; preservar `null` como no visitado y tratar signos métricos como descriptivos.
- **Bloqueos**: conectar API privada y base real requiere el integrador (frente 6), pruebas de DB/RLS y QA de frontend. No se solicita fusionar, publicar ni desplegar desde este frente.

**Avance base preservado: 27%; alcance ampliado N/D.** Código nuevo no aumenta el porcentaje sin validación integral. **Estado de preparación para integración: candidato técnico con pruebas focalizadas, NO listo para lanzamiento ni certificación.**

## Bloque 3 — exploración incremental y contrato web/Android (2026-10-27)

**Base inicial:** `fd8be3ca651be71040e143ce688a525cc404cf45`. Trabajo exclusivo en `feat/detroid-chat-01-motor`. No se toca `detroid`, `main`, producción, Stripe ni Supabase remoto.

### Implementación

- `lib/detroid/retrospective.ts`: se conserva `explore` y sus contratos de ejecución. Ahora falla de forma controlada con `INVALID_EXPLORATION` ante `input` nulo o comando nulo/no objeto. El resultado terminado rechaza `EXPLORATION_OVERFLOW` cuando la resta de métricas finales finitas no es finita: evita `Infinity` convertido en `null` durante serialización JSON. No cambia el original ni escribe ningún intento.
- `lib/detroid/exploration-presentation.ts`: se añade `presentExploration(scenario, original, input, allowed)` y tipo público `ExplorationPresentation`, `schemaVersion:1`. Consume `explore`; no crea segundo motor ni evalúa rutas ocultas. Retorna `status`, `current` (nodo y **solo sus opciones actuales**), `timeline` (visitadas + actual), `edges` (ejecutadas), `outcomeDifferences` (solo al terminar), y banderas `outcomesAreSimulated:true`, `causalBasis:'scenario_rule_replay'`, `requiresReview:true`, `grantsIndependentEvidence:false`. Reutilizable web/Android.
- `tests/detroid-exploration-presentation.test.mjs`: diez pruebas de rutas parciales/finalizadas, no divulgación futura, autorización, entrada inválida, idempotencia, revisión de límites numéricos, aislamiento de entradas y concurrentes de solo lectura.

**Commits publicados en este bloque:** `4a0647660e6ad50103b3ac71e8f814cfaec52e7b` (guardas), `6a7f936af77c6764de0321d9c2d91601ce54bc5f` (contrato), `17a0656c126c7fe07dfbf4d1336d9f1ec4cb20f7` (pruebas).

### Evidencia y alcance

- **PASS 10/10**: `node --experimental-strip-types --test tests/detroid-exploration-presentation.test.mjs`, ejecución local aislada.
- **PASS 41/41**: `node --experimental-strip-types --test tests/detroid-*.test.mjs` en subconjunto LOCAL de pruebas copiadas de bloques previos y las diez nuevas; no se afirma suite completa del repositorio.
- **PASS**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-analysis.ts lib/detroid/saved-comparison.ts lib/detroid/saved-comparison-service.ts lib/detroid/exploration-presentation.ts` en esa copia.
- **Limitaciones**: `/mnt/data/detroid-motor-check` es copia parcial. Contiene `campaign.ts` reproducido del capítulo inspeccionado, y **`practice-actions.ts` es un sustituto local focalizado**; no hay clon integral ni validación del módulo real de práctica. Se ejecutaron los cuatro módulos mencionados con sus imports locales.
- **NOT RUN**: `npm test` del repositorio completo, `npm run typecheck` integral, `npm run build`, CI remoto, HTTP, autorización real/RLS, QA de navegadores y Android.

**Contrato para Frente 6:** `presentExploration` debe ejecutarse solo tras autenticar y autorizar intentos terminados en servidor, con política confiable; el argumento `allowed` no puede provenir de JSON cliente. La API futura debe hacer control de revisiones, no-store, RLS y no enviar el escenario entero. Web/Android deben respetar `outcomeDifferences:null` para rutas incompletas y nunca atribuir competencias certificadas.

**Preparación para integración:** candidato para revisión y pruebas en checkout completo, no certificado ni listo para despliegue. **Avance Detroid base 27% conservado; alcance ampliado N/D**.
