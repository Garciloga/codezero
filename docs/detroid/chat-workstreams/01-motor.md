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

## Bloque 4 — auditoría causal reconciliada (2026-10-27)

**Base inalterada:** `fd8be3ca651be71040e143ce688a525cc404cf45`. Rama única `feat/detroid-chat-01-motor`, sin fusionar a `detroid`/ `main`, sin SQL, UI, Stripe, producción ni cambios en Supabase remoto.

### Código

- **Nuevo** `lib/detroid/causal-audit.ts`: `auditObservedCausality(scenario,commands):CausalAudit` crea una proyección `schemaVersion:1` solo para un intento completado **previamente autorizado**. Depende de `replay` y `analyzeObservedConsequences`, **no** implementa un motor nuevo ni crea/reescribe intentos.
- Para cada decisión observada devuelve `before`, `after`, `observedChange`, `cumulativeFromInitial`, `appliedEffects`. Cada efecto describe momento inmediato/diferido, decisión de origen, secuencia de observación y cambio declarado por las reglas del escenario; el resumen `sources` agrupa únicamente causas ejecutadas y efectos observados.
- Reproduce en el **orden original de aplicación del motor** las alteraciones de métricas y contrasta valores numéricos exactos con `Event.after`; si difieren, falla con `CAUSAL_AUDIT_MISMATCH`. Diferencias no finitas fallan con `CAUSAL_AUDIT_OVERFLOW`, o `CAUSAL_OVERFLOW` desde el módulo precedente.
- Límites para proyección JSON: máximo **1024 comandos recibidos**, **4096 observaciones** y **65536 celdas de métricas** por historiales/observaciones. El límite de observaciones se comprueba después de construir la proyección interna, por lo que limita la **salida**, no reemplaza límites de cómputo al cargar escenarios enormes.
- Garantías descriptivas: `consistency:'exact_replay'`, `causalBasis:'scenario_rule_replay'`, `requiresReview:true`, `outcomesAreSimulated:true`, `grantsIndependentEvidence:false`. No se pretende demostrar causalidad del mundo real ni competencia profesional. No divulga comandos con `requestId`, efectos `pending`, nodos alternativos, rúbrica ni nodos que no fueron visitados.

**Nuevas pruebas** `tests/detroid-causal-audit.test.mjs`:
1. reconciliación inmediata y diferida por paso;
2. dos causas con diferidos activados en la misma decisión, conservando el orden del motor;
3. exclusión de reglas futuras no activadas y ramas nunca recorridas;
4. reintentos idempotentes e inmutabilidad;
5. rechazo de intentos incompletos/comandos inválidos;
6. límites de entrada y proyección;
7. overflow de diferencias pese a métricas finales finitas;
8. cobertura de todas las rutas finalizadas del primer escenario;
9. dieciséis auditorías concurrentes de solo lectura.

### Commits y verificación

- `56b1b15639e58c0ef15d4b95975f1dad2f59b03d`: nuevo módulo.
- `041c9817fbf8463911ebaf02b4bb229beb81da06`: nueve pruebas.

**Hashes de blob cotejados en GitHub con `git hash-object` de los archivos locales ejecutados:**
- `lib/detroid/causal-audit.ts`: `3241127009e66120fc9d942c38c0128f59389b80`.
- `tests/detroid-causal-audit.test.mjs`: `896453a8ec909ddd8ce8f80dedd67cb42f5e49e4`.

Ejecución real en la copia parcial `/mnt/data/detroid-motor-check`:
- **PASS 9/9** `node --experimental-strip-types --test tests/detroid-causal-audit.test.mjs`.
- **PASS 50/50** `node --experimental-strip-types --test tests/detroid-*.test.mjs` para los seis archivos de prueba **presentes en la copia**, no todas las pruebas `detroid-*.test.mjs` existentes en GitHub.
- **PASS** `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-analysis.ts lib/detroid/causal-audit.ts lib/detroid/saved-comparison.ts lib/detroid/saved-comparison-service.ts lib/detroid/exploration-presentation.ts`. Solo typecheck focalizado local.
- Primer escenario límite de la nueva prueba numérica falló por **fixture incapaz de desbordar**. Se corrigió el fixture y se repitió: resultado final 9/9 PASS. No se ocultó el fallo de diseño de la prueba.
- **NOT RUN**: checkout integral, `npm test` global, `npm run typecheck` completo, `npm run build`, CI de commits nuevos, RLS/PostgreSQL, HTTP, navegadores y dispositivos Android. La carpeta local emplea sustituto de `practice-actions.ts` y un `campaign.ts` reproducido del archivo inspeccionado.

### Contrato para Frente 6 — integración maestra

- Invocar `auditObservedCausality` **solo después** de cargar intento finalizado mediante dependencia de repositorio confiable, comprobar sesión verificada, propiedad, permisos vigentes, escenario inmutable y política en servidor. Esta función es pura: **no autentica**.
- No aceptar del cliente los `commands`, `scenario` ni `allowed`. No revelar el grafo del escenario. El servidor construye la entrada desde fuentes autorizadas y responde con política `no-store` tras controles de revisión.
- `CausalAudit.schemaVersion=1` se puede proyectar a tablas/árboles de web y Android; mostrar el nexo `source.sequence → observedSequence` exclusivamente como vínculo dentro de simulación, nunca como diagnóstico causal del desempeño real.
- La auditoría conserva `steps` y `sources` para trazabilidad; no es prueba de independencia académica o certificación. El integrador debe completar pruebas DB/RLS, casos concurrentes reales y regresiones del repositorio completo.

**Preparación para integración:** candidato de código con 50 tests focalizados PASS, pendiente de certificación técnica integral. **Avance base Detroid 27% conservado; alcance ampliado N/D.** No se aumenta el porcentaje por código sin validar en el sistema completo.


## Bloque 5 — proyección privada de comparaciones web/Android (2026-10-27)

**Base conservada:** `fd8be3ca651be71040e143ce688a525cc404cf45`. Trabajo exclusivo en `feat/detroid-chat-01-motor`, PR central #262 DRAFT sin alterar. Sin SQL, React, rutas API, Stripe, Supabase remoto, producción ni despliegues.

### Código entregado

1. **`lib/detroid/comparison-presentation.ts`** (nuevo): `presentSavedComparison(comparison):ComparisonPresentation`. Adapta exclusivamente el resultado **ya autorizado** de `compareSavedAttempts` a un DTO serializable `schemaVersion:1` para web/Android. Conserva escenario/versionado, IDs/revisiones, métricas simuladas, ayuda declarada, presencia por nodo y diferencias de elección, asistencia, secuencia, confianza y **booleano de justificación cambiada**. Incluye efectos inmediatos, diferidos observados y acumulados ya calculados por el comparador, sin inventar nuevas relaciones causales.
2. **Privacidad por minimización de datos**: `reasonTextIncluded:false`. El DTO **nunca incluye** el texto libre `reason`, `requestId`, datos de reglas `pending`, ramas no visitadas, rúbrica, puntuación de competencias ni dictamen de ganador. Una vista futura con razones textuales exigirá revisión de política y nueva autorización, no un flag de cliente.
3. **Semántica conservadora**: `basis:'same_scenario_version'`, `causalBasis:'scenario_rule_replay'`, `outcomesAreSimulated:true`, `confidenceIsSelfReported:true`, `requiresReview:true`, `grantsIndependentEvidence:false`. Nodo ausente mantiene `null`; signo del delta no equivale a mejor resultado. `summary` cuenta solo filas comparables o únicas y cambios descriptivos, nunca un score.
4. **Límites de proyección**: máximos de 1024 filas, 128 métricas y 4096 efectos diferidos proyectados. Rechaza `Infinity`/`NaN` en mapas y diferencias, y evita claves `__proto__`, `prototype` y `constructor` en mapas de métricas. La función **no es un límite de autenticación** y nunca debe aceptar JSON arbitrario de clientes.
5. **`lib/detroid/comparison-presentation-service.ts`** (nuevo): `comparisonPresentationService(deps).compare(actor,input)` llama primero a `savedComparisonService(deps).compare`, cuya lógica exige propiedad personal y permiso vivo de ambos intentos, igualdad de escenario/versionado, revisiones exactas y política de comparación explícita; solo después reduce el resultado a la proyección sin razones. El Actor y dependencias deben venir de adaptadores de servidor verificados.
6. **Pruebas nuevas** `tests/detroid-comparison-presentation.test.mjs` (11) y `tests/detroid-comparison-presentation-service.test.mjs` (5), sin alterar pruebas existentes.

### Evidencia verificable de la ejecución

- Ejecución local de las **16 nuevas**: **PASS 16/16** tras corregir el primer prototipo de mapa de métricas. El primer prototipo había devuelto objetos sin prototipo: Node `assert.deepStrictEqual` mostró dos pruebas FAIL a pesar de ser JSON-equivalentes. Se corrigió a objetos planos y se repitió con 11/11 PASS para el DTO puro.
- **PASS 66/66**: `node --experimental-strip-types --test tests/detroid-*.test.mjs` ejecutado desde la copia local parcial `/mnt/data/detroid-motor-check`. Son ocho archivos disponibles en esa carpeta, no todos los tests Detroid del repositorio.
- **PASS typecheck focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/comparison-presentation.ts lib/detroid/comparison-presentation-service.ts` y dependencias transitorias, en la misma copia local.
- **Hashes Git coinciden (4/4) con los archivos realmente probados**:
  - `comparison-presentation.ts`: `c40c23343c20f6cec9f18f5dfc1cd656e6019dac`.
  - `comparison-presentation-service.ts`: `86899f39cc65527d64f112c9c5c457ee8990c5b4`.
  - `detroid-comparison-presentation.test.mjs`: `7d1635b3de7e0a6c4c562e754b00ded088d6d37f`.
  - `detroid-comparison-presentation-service.test.mjs`: `b8fbbe7a782f2a8642da178efeb336f08a430d15`.
- Commits:
  - `5ab01b7deae4d5187559c38c2e0d1f7f0d1b0ae7` — DTO redacted.
  - `f6dd365e2728edf0ad406df83e1371f7b18a75c2` — wrapper service.
  - `e797ffeaaf98890f5e8be564d393fd92180d81b9` — pruebas DTO.
  - `b99203483ad12305f46b1068cceeae92962458ff` — pruebas de autorización del wrapper.

**Limitaciones y NOT RUN**: `/mnt/data/detroid-motor-check` sigue siendo una copia **parcial** que utiliza un stub local en `practice-actions.ts`, distinto del archivo verdadero del repositorio. No se ejecutaron `npm test` global, `npm run typecheck` integral, `npm run build`, CI de estos commits, QA HTTP/RLS/PostgreSQL, Chromium ni Android. Los controles concurrentes de los tests son simulaciones read-only locales y **no** demuestran atomicidad del adaptador real.

### Contrato de integración para el Frente 6

- Punto de entrada recomendado en servidor: `comparisonPresentationService(deps).compare(verifiedActor,{leftId,rightId,expectedLeftRevision,expectedRightRevision})`.
- El integrador debe proporcionar sesión verificada, `deps.repository.read` y `deps.access` con RLS/membresía vigente, `deps.scenario` confiable y `deps.allowSavedComparison` deny-by-default. **No aceptar** actores, decisiones, resultados, escenarios o políticas del JSON del cliente.
- La relectura del servicio actual es defensiva, pero no elimina todas las carreras TOCTOU: se exige plan de snapshot transaccional y pruebas reales de revocación. La ruta futura debe ser privada, `Cache-Control: no-store` y con errores que no revelen la existencia de intentos ajenos.
- Consumidores web/Android leerán `schemaVersion:1`, `summary`, `nodes`, `metrics` y `assistance`. Deben respetar `null` cuando el nodo no fue visitado en ambos intentos, impedir interpretaciones de puntuación/certificación y no renderizar narrativas de terceros.
- Reconciliar los cambios de este frente en Frente 6 contra HEAD actual de `detroid`, sin que Frente 1 modifique directamente #262.

**Estado:** código preparado para revisión estática e integración coordinada, no listo para producción ni certificación. **Avance base: 27% sin cambios; alcance ampliado: N/D.**


## Bloque 6 — regresión transversal e informe de integración (2026-10-27)

**Restricciones comprobadas**: rama exclusiva `feat/detroid-chat-01-motor`, base inicial `fd8be3ca651be71040e143ce688a525cc404cf45`, PR central #262 continúa DRAFT y `detroid` no se modifica. No se ejecutaron merges, despliegues, SQL ni Supabase remoto.

### Nuevo test de contratos cruzados

- Archivo nuevo: `tests/detroid-integration-contracts.test.mjs`.
- Commit: `1091a255aa12848a22fd4c4a32f9a2fb49f71da5`.
- Hash Git verificado contra copia local exacta: `58fafa72354e39a08963572ad631aa636d98c265`.
- Doce pruebas reales: 1) igualdad entre servicio autorizado, comparador puro, DTO y `replay`; 2) nodos ausentes como `null` y orden de bifurcaciones; 3) semántica de privacidad por contrato; 4) todas las combinaciones de rutas finalizadas; 5) idempotencia y revisión persistida; 6) denegación de otros propietarios/cuentas empresariales; 7) incompatibilidad de versiones, historial incompleto y revisión obsoleta; 8) política/permiso denegado; 9) cambio de revisión entre las dos lecturas; 10) 24 lecturas concurrentes aisladas; 11) transiciones inválidas y colisión de idempotencia; 12) igualdad de diferencias finales en exploración y comparación.
- **Resultado inicial**: 10/12, dos fallos en las expectativas nuevas: (a) `presentExploration` **sí transmite justificaciones privadas de las decisiones visitadas al actor autorizado**; a diferencia de `presentSavedComparison` y `auditObservedCausality`, que las eliminan; (b) una copia de reintento local infló indebidamente el número de revisión con `commands.length`. Se corrigieron los **fixtures/expectativas del test**, no el motor: la revisión persistida se mantuvo inalterada y la exploración se identificó explícitamente como canal autorizado con texto.
- **PASS 12/12** tras ajustar las expectativas y volver a ejecutar.
- **PASS 78/78** en suite focalizada local de NUEVE archivos `tests/detroid-*.test.mjs` presentes en `/mnt/data/detroid-motor-check`, ejecutada con `node --experimental-strip-types --test tests/detroid-*.test.mjs` y vuelta a ejecutar después de cotejar `exploration-presentation.ts` byte a byte por blob SHA remoto (diferencia local previa era solo una línea vacía). El resultado final fue 78 PASS / 0 FAIL. Log local en `/mnt/data/detroid-block6-tests.log` (no se publica como artefacto del repositorio).
- **PASS**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-analysis.ts lib/detroid/causal-audit.ts lib/detroid/saved-comparison.ts lib/detroid/saved-comparison-service.ts lib/detroid/exploration-presentation.ts lib/detroid/comparison-presentation.ts lib/detroid/comparison-presentation-service.ts` dentro de esa copia local.
- Las fuentes creadas en este frente y el nuevo archivo de pruebas se cotejaron contra los blobs remotos cuando se modificaron. Sin embargo el arnés NO es checkout completo: `engine.ts` y `campaign.ts` son reproducciones de los archivos inspeccionados, `attempt-service.ts` contiene únicamente declaraciones de tipos y `practice-actions.ts` es un sustituto local. Por eso 78/78 es **QA focalizada**, nunca certificación integral o prueba de CI verde.
- **NOT RUN**: todo `npm test` del repositorio, `npm run typecheck` integral, `npm run build`, CI de commits, pruebas HTTP con sesión JWT, RLS en PostgreSQL, transacciones de snapshot y UI de navegador/Android.

### Matriz de contratos, funciones y responsables

| Contrato | Archivo | Responsable de integración | Requisito de autorización | Salida / precaución |
| --- | --- | --- | --- | --- |
| Simulador determinista `replay` | `engine.ts` existente | Motor/Frente 6 | Solo escenario confiable; la capa de servicio exige sesión | Estado reconstruido; nunca aceptar métricas del cliente |
| Auditoría descriptiva `auditObservedCausality` | `causal-audit.ts` nuevo | Frente 6 + QA | Intento finalizado, propio y autorizado | `schemaVersion:1`; reglas observadas y orden exacto, sin evidencia independiente |
| Motor de efectos observados `analyzeObservedConsequences` | `causal-analysis.ts` nuevo | Frente 6 | Igual | Solo efectos inmediatos y diferidos activados |
| Comparador puro `compareSavedAttempts` | `saved-comparison.ts` extendido | Frente 6 | Autorizar **AMBOS** intentos y revisar revisiones primero | Puede contener `reason` privado: **no exponer directamente al cliente** |
| Servicio dual `savedComparisonService` | `saved-comparison-service.ts` nuevo | Frente 6 | Actor verificado, propiedad personal, permiso read de ambos, política deny-by-default | Relectura defensiva, no atómica; exigir snapshot transaccional/RLS |
| DTO reducido `presentSavedComparison` | `comparison-presentation.ts` nuevo | Web/Android + Frente 6 | Solo sobre resultado autorizado del comparador | `schemaVersion:1`, **sin texto de justificaciones**; `reasonChanged` booleano |
| Envoltura privada `comparisonPresentationService` | `comparison-presentation-service.ts` nuevo | Frente 6 | Reutiliza servicio dual antes de proyectar | Punto de entrada candidato para API privada, `no-store`; no crear endpoint aquí |
| Alternativas controladas `explore` | `retrospective.ts` extendido | Frente 6 | Original finalizado + política autoriza exploración | No escribe intentos; diferencias finales solo si ruta termina |
| DTO progresivo `presentExploration` | `exploration-presentation.ts` nuevo | Web/Android + Frente 6 | Acceso autorizado para original y política explícita `allowExploration` | `schemaVersion:1`; **sí incluye texto de justificación en decisiones visitadas** del actor autorizado |

### Precondiciones de integración — orden sugerido

1. **Reconciliar commits** de esta rama con los cinco frentes restantes en la **rama exclusiva de Frente 6**; verificar solapamientos de tipos, sin fusionar `main` ni escribir directamente en `detroid`. Conservar este documento y SHAs como prueba de procedencia.
2. Crear adaptador de backend privado con sesión verificable y esquema inmutable; pasar `Actor` desde autenticación del servidor, `deps.scenario` desde registro de escenarios y `deps.repository` respaldado por RLS. No aceptar `actor`, `commands`, `scenario`, `allowSavedComparison` ni `allowExploration` del cliente.
3. Incorporar **snapshot transaccional** para el par de intentos y ejecutar pruebas reales de revocación y concurrencia; la relectura actual en dos pasos no da garantía transaccional frente a carreras TOCTOU. Errores de otro propietario deben mapearse a respuesta no reveladora.
4. Mantener `Cache-Control:no-store`; confirmar que comparación solo acepta intentos terminados y personales. Si la autorización para intentos corporativos se diseña después, requiere política distinta explícita: **no eliminar restricciones aquí por conveniencia**.
5. **Distinguir tratamiento de texto privado**: comparación para UI omite `reason`; exploración autorizada incluye las justificaciones de decisiones del historial recorrido. Revisar política de acceso y pruebas de privacidad antes de mostrar cualquier exploración a supervisores, equipos o terceros.
6. Ejecutar contra HEAD reconciliado `npm test`, `npm run typecheck`, `npm run build`, integración de API, tests RLS multiempresa y QA PC/Android. Registrar PASS/FAIL/BLOCKED con SHA. Mantener #262 DRAFT hasta QA/reconciliación final y aprobación correspondiente.

### Declaración de estado

**Frente 1, bloques 1–6:** trabajo de código y contratos listo para entrega técnica a integración, **no listo para producción ni certificado**. Los 78 PASS son locales/focalizados. El porcentaje base de Detroid **27% se conserva**; el avance total con alcance ampliado **N/D** hasta contar con una medición verificada del roadmap y QA integradas.


## Bloque 7 — huellas estables y protección de instantáneas (2026-10-27)

Se continuó exclusivamente desde la rama `feat/detroid-chat-01-motor`, basada inicialmente en `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 `detroid` DRAFT permanece sin ediciones, igual que `main`, producción, Stripe y Supabase remoto.

### Defecto corregido

El comparador candidato previamente contrastaba dos objetos `Attempt` con `JSON.stringify(second)!==JSON.stringify(first)`. Se detectaron dos fallos de ese procedimiento: **falsos conflictos** si PostgreSQL/repository serializa las mismas propiedades JSON en distinto orden; y **falso negativo** si `repository.read` devuelve la misma referencia de objeto mutable y esa referencia cambia entre `deps.scenario` y la segunda lectura, ya que el primer objeto había cambiado también. El problema fue encontrado mediante inspección y cubierto con tests de regresión.

### Correcciones realizadas

1. **Nuevo** `lib/detroid/comparison-snapshot.ts`: `comparisonSnapshot(value:unknown):string` captura una huella determinista e inmutable de valores JSON confiables del repositorio. Canoniza el orden de propiedades de objetos (incluidas propiedades adicionales de política), conserva el orden de arrays/decisiones y diferencia ausente/null/valor. No interpreta `toJSON` ni acepta prototipos ajenos a objetos simples, ciclos, valores especiales, funciones, `undefined` o números no finitos. Limita la profundidad a 64, las entradas recorridas a 100 000 y la longitud de la huella a 32 millones de caracteres. Esta cadena **no es criptográfica**, ni tiene validez de firma, control de autorización o transacción.
2. **Modificado** `lib/detroid/saved-comparison-service.ts`: tras la primera lectura/autorización, captura `firstSnapshots=first.map(comparisonSnapshot)` **antes** de esperar por política y escenario. Tras la segunda lectura/autorización, compara una nueva huella con la cadena original; se sigue denegando cualquier cambio en revisión o contenido, y se conserva la revalidación final de política. No se cambió la interfaz pública `savedComparisonService(deps).compare(actor,input)`.
3. **Nuevos tests** `tests/detroid-comparison-snapshot.test.mjs` (12 pruebas) y `tests/detroid-comparison-snapshot-service.test.mjs` (6 pruebas): equivalencia ante reordenamiento de propiedades; cambios anidados con revisión idéntica; metadatos de autorización; orden de decisiones; `null`/ausencia; mutación de referencia; entrada malformada; profundidad/colecciones; nombres peligrosos de claves; denegación NOT_FOUND; concurrencia read-only.

### Commits de este bloque

- `040d6b854a89d6df2123063f25d7155e79dc385d`: módulo `comparison-snapshot.ts`.
- `2bb5f088469dfd978437e89ce5414411e2ef09e5`: actualización del servicio dual.
- `3c8847217fa0924370b307e20cdfe8864a5e3333`: doce pruebas unitarias.
- `a9d542198369c273650c70a5e8d22ed40a9a3115`: seis pruebas de integración del servicio.

### QA realmente ejecutada

- **PASS 12/12** del módulo de huellas usando `node --experimental-strip-types --test tests/detroid-comparison-snapshot.test.mjs` en una copia local **idéntica**, validada por hash Git.
- **PASS 18/18** junto con seis pruebas del servicio usando `node --experimental-strip-types --test tests/detroid-*.test.mjs` en la carpeta `/mnt/data/detroid-block7`. **Importante**: las seis pruebas del servicio se ejecutaron con `saved-comparison-service.ts` real y un **doble local** para `compareSavedAttempts` y las declaraciones mínimas del servicio/escenario. Las pruebas del repositorio usan las implementaciones verdaderas; **no se han ejecutado en el checkout real**. Este arnés acota y no certifica la interacción con el motor.
- **PASS focalizado** de `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/saved-comparison-service.ts` (sobre dependencias mínimas en copia local).
- Verificación Git `git hash-object` frente a GitHub `fetch_file`: **4/4 archivos coinciden**, incluido el servicio actualizado, el módulo nuevo y las dos pruebas nuevas.
- **NOT RUN**: suite completa del repositorio, `npm run typecheck` global, build Next.js, CI de commits, pruebas PostgreSQL/RLS, mocks de fallos transaccionales de base de datos, API real y QA web/Android.

### Dependencias, garantías y condiciones para integrar

La huella mejora **solo** la detección de cambios entre dos lecturas observadas, no elimina carreras **después** de la última lectura, ni sustituye `repeatable-read`/`serializable` o RLS. Se necesita adaptador PostgreSQL transaccional del Frente 6 y pruebas reales de cambios concurrentes/visibilidad, además de respuesta HTTP privada `no-store`. Antes de integrar en `detroid`, revisar que los registros persistidos se proyecten a objetos JSON planos sin `undefined`, prototipos especiales ni campos no serializables. Un adaptador de ORM que entregue instancias especiales deberá normalizarlas **en el repositorio confiable**, nunca silenciar campos de autorización en el helper.

El resto de contratos de causalidad, exploración y comparación permanece sin cambios; no se han emitido certificaciones ni se otorga evidencia independiente. **Frente 1: candidato para reconciliación técnica, no certificado ni desplegable todavía. Detroid base: 27% conservado; ampliado: N/D.**


## Bloque 8 — descriptores seguros de huellas y regresión con fuentes reales (2026-10-27)

**Rama exclusiva:** `feat/detroid-chat-01-motor`, desde la base original `fd8be3ca651be71040e143ce688a525cc404cf45`. El PR #262 sigue DRAFT, `detroid` y `main` intactos, sin SQL, Supabase remoto, Stripe, producción ni despliegue.

### Auditoría

Se enumeraron las carpetas originales vía GitHub: **30 archivos de prueba con prefijo `detroid-`** en `tests/` y **28 módulos** en `lib/detroid/` al iniciar este bloque. Se recuperaron la prueba original `tests/detroid-comparison-snapshot.test.mjs` (hash Git `f77d8f626706bd5e9e19cafa1efae9ddaeb1edbf`) y el módulo `comparison-snapshot.ts` desde la rama de trabajo. No fue posible realizar `git clone` desde el entorno local por error de resolución DNS hacia GitHub; no se usaron herramientas ni cuentas de producción.

### Defecto corregido

El serializador anterior construía huellas mediante `Object.keys(item)` y accesos `item[key]`: podía **ignorar** propiedades con símbolos o no enumerables y podía **ejecutar getters** no confiables mientras tomaba la huella. Aunque los intentos deben provenir de objetos JSON del repositorio, el servicio no debe omitir metadatos de un objeto accidentalmente especial ni provocar efectos colaterales durante la validación.

- **Archivo modificado:** `lib/detroid/comparison-snapshot.ts`.
- Utiliza `Reflect.ownKeys` y `Object.getOwnPropertyDescriptor` para leer **solo valores propios enumerables** de objetos planos. Rechaza claves `Symbol`, descriptores getter/setter y propiedades no enumerables; para arrays mantiene `length` como la única propiedad no enumerable permitida, y exige índices propios enumerables normales. No ejecuta getters ni omite campos implícitamente.
- Conserva comparación independiente del orden de propiedades y sensible al orden de comandos. Admite objetos JSON planos, congelados y diccionarios sin prototipo. Mantiene límites existentes de profundidad, entradas y longitud.
- **Nuevo test:** `tests/detroid-comparison-snapshot-structure.test.mjs` con ocho pruebas para símbolos, metadatos no enumerables, getters no ejecutados, propiedades extra/ocultas en arrays, objetos congelados y diccionarios sin prototipo.

### Commits y hashes exactos

- Commit del módulo: `77fa6c18d49d63e417221a24003e85546b3b166d`; hash Git de contenido local publicado `8b69ce91897357b293ec1f2bbef2f9e67969b358`.
- Commit de pruebas: `8ae8c75339780e96132bf7c9adb1eea51df19b52`; hash Git local publicado `901721585561d4757ee6a34dd707bed70791b9f5`.
- Los dos hashes fueron consultados de nuevo en GitHub y **coinciden con los archivos locales ejecutados**.

### QA efectivamente ejecutada

- **PASS 20/20**: `node --experimental-strip-types --test tests/detroid-comparison-snapshot.test.mjs tests/detroid-comparison-snapshot-structure.test.mjs` en `/mnt/data/detroid8`, con el test original de la rama **recuperado textualmente** y verificado por hash (12/12) y el nuevo (8/8), sobre el módulo corregido exacto.
- **PASS** typecheck focalizado de `lib/detroid/comparison-snapshot.ts` mediante `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck`.
- **NOT RUN**: suite íntegra de los 30 tests Detroid, `npm test` global (351 archivos existentes en el directorio tests, sin confirmar que todos sean pruebas ejecutables), `npm run typecheck` integral, build Next, GitHub CI, Supabase/RLS, transacciones PostgreSQL, pruebas API, navegación real y Android. Las pruebas de este bloque verifican el serializador; **no acreditan** la integración completa con `savedComparisonService`.

### Riesgos y entrega a Frente 6

El adaptador de repositorio debe entregar registros **JSON propios enumerables, sin getters, símbolos, objetos ORM especiales ni campos ocultos**. Si necesita normalización, esta se aplica en el repositorio confiable con esquema explícito; nunca se eliminan metadatos de autorización arbitrariamente para hacer pasar la huella. Esta huella es detector defensivo entre dos lecturas, **no** es hash criptográfico, snapshot transaccional ni sustituto de RLS.

Para integración, ejecutar las pruebas existentes del comparador, autorizar ambos intentos, conservar el contrato de privacidad de texto libre y probar con una transacción real una actualización concurrente después de la última comprobación. Conciliar solo en rama del Frente 6, sin tocar directamente el borrador central.

**Resultado: candidato técnico mejorado; no certificado ni desplegado. Porcentaje base Detroid 27% conservado; alcance ampliado N/D.**


## Bloque 9 — cierre de autorización estricta y última política (2026-10-27)

**Alcance confirmado:** rama única `feat/detroid-chat-01-motor`, PR maestro #262 `detroid` DRAFT sin ediciones, sin merge, despliegue, SQL, producción ni Stripe. Base de referencia `fd8be3ca651be71040e143ce688a525cc404cf45`.

### Riesgos detectados

La versión previa de `savedComparisonService` comprobaba `!permission.read` y `!await deps.allowSavedComparison(...)`, lo cual podía aceptar **valores truthy distintos del booleano `true`** devueltos por un adaptador defectuoso (p. ej., `"yes"`, `1`, `{}`). Además, la última llamada asíncrona a `allowSavedComparison` podía mutar objetos `Attempt` reutilizados **después** de la última comparación de huellas, dejando la proyección con datos distintos de los autorizados.

### Solución

- **Modificado** `lib/detroid/saved-comparison-service.ts`: los accesos a ambos intentos exigen `permission?.read===true` en ambas lecturas, y ambas evaluaciones de política requieren resultado estrictamente `true`.
- Tras la segunda consulta de política, antes de la proyección síncrona, se verifica que el actor siga activo y posea ambos intentos. Se coteja **de nuevo** cada `comparisonSnapshot` contra su cadena original capturada antes de la primera política; cualquier mutación de historial o revisión provoca `REVISION_CONFLICT`.
- Se mantienen versiones, propiedad personal, autorización individual para ambos registros y política deny-by-default. No se cambia el formato de `ComparisonPresentation`.
- **Nuevo** `tests/detroid-comparison-policy-hardening.test.mjs`: 9 pruebas para autorización correcta, respuestas no booleanas, mutaciones en la política final, cambio de titular/revisión, revocación del actor y 20 comparaciones read-only concurrentes.

### Commits y fuentes verificadas

1. `455196b5e17c689f2ed9aa39834aba18cf73a4a4` — autorización estricta y revalidación post-política.
2. `671fc60adc8aed971575b6bf14463e5fb4c6afdd` — 9 casos de regresión.

Hashes de GitHub iguales a archivos del arnés realmente ejecutados:
- Servicio actualizado: `15db4f9ba5e745a5efeb8e73e2508b278d3e4126`.
- Test nuevo: `c58b6ac29f0a8df19b5217f06507f1393071bb38`.
- Fuente original de `comparison-snapshot.ts`: `8b69ce91897357b293ec1f2bbef2f9e67969b358`.
- Prueba original de huellas: `f77d8f626706bd5e9e19cafa1efae9ddaeb1edbf`.
- Prueba de descriptores: `901721585561d4757ee6a34dd707bed70791b9f5`.

### QA ejecutada — límites estrictos

- **PASS 9/9**: nuevo test del servicio en `/mnt/data/detroid9`. Primera ejecución había fallado por un error de test: se generaron registros con ID `a/b` mientras se consultaban `left/right`. Se corrigió el **fixture** (no el motor) y se repitió.
- **PASS 29/29**: comando `node --experimental-strip-types --test tests/detroid-*.test.mjs` en esa misma carpeta local, integrando las 9 nuevas con las **12 pruebas originales** recuperadas desde GitHub para las huellas y **8 de descriptores**, con módulos ejecutados cotejados por hashes Git.
- **PASS focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/saved-comparison-service.ts` en `/mnt/data/detroid9`.
- **Advertencia crítica de alcance**: el arnés usa el `saved-comparison-service.ts` **real y exacto**, y el `comparison-snapshot.ts` **real y exacto**. `attempt-service.ts` se limita a declaraciones locales de tipos y `saved-comparison.ts` se sustituye por una proyección sencilla **solo para las 9 pruebas de autorización**. Por tanto, las 29 PASS **NO** validan el motor real de comparación ni el servicio con la base/ORM. La validación del comparador contra fuentes reales sigue pendiente.
- **NOT RUN**: suite completa (30+ tests Detroid), `npm test` global, `npm run typecheck` integral, `npm run build`, CI, API Next.js, PostgreSQL con RLS y transacciones, pruebas PC/Android.

### Pendientes y entrega a integración

El adaptador real debe devolver booleans explícitos en `deps.access.read` y `deps.allowSavedComparison`. Toda lectura de `Attempt` debe ser JSON plano; la huella solo detecta cambios **entre las lecturas verificadas**, no resuelve carreras después de la última comprobación ni es una transacción. El Frente 6 deberá incorporar snapshot transaccional, sesión y RLS verificadas, y ejecutar el comparador real con la suite completa. No se fusionó ni desplegó nada. **Preparación:** revisión/integración técnica pendiente de QA integral. **Detroid base 27% conservado, alcance ampliado N/D.**


## Bloque 10 — regresión del comparador real y reparación de fixture (2026-10-27)

**Límites operativos:** cambios únicamente en `feat/detroid-chat-01-motor`, base original `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 sigue DRAFT, `detroid` y `main` sin modificaciones directas, sin merges, Stripe, RLS remoto ni despliegues.

### Mejora de calidad verificada (no una nueva funcionalidad de negocio)

Los nueve tests nuevos del bloque 9 se habían ejecutado con el servicio verdadero, **pero usando un comparador sustituido** en el arnés. Al repetirlos con el motor y comparador reales, se descubrió que el fixture positivo de `tests/detroid-comparison-policy-hardening.test.mjs` devolvía un escenario ficticio `{id:'sample',version:1}` **sin nodos**. Esto producía `INVALID_SCENARIO` al llegar a `compareSavedAttempts`. En primera regresión real, **37/39 PASS** y dos fallos de fixture (test positivo y test de 20 comparaciones concurrentes).

**Corrección publicada:**
- `tests/detroid-comparison-policy-hardening.test.mjs` ahora importa `FIRST_CHAPTER` original y crea dos intentos terminados sobre rutas diferentes: `request/promise → commitment/check → review/recover` y `request/investigate → findings/training → commitment/check → review/maintain`.
- Revisiones esperadas `3` y `4`; IDs propios `left` y `right`. `deps.scenario` retorna el escenario real y no el stub.
- El test positivo ahora exige el resultado real `capacity: left=25, right=40, difference=15`, `sequenceDifference=1` en `commitment` y origen del efecto diferido del nodo `request` observado en secuencia `2`. Un comparador que solo fabricara `kind:'saved_attempt_comparison'` ya **no puede** aprobarlo.
- **Commits**: `2c53cd90f6b6c29c75f21e7335873004733c0208` (fixture válido); `b47db12b13a9334dd33a636da07da184f5f8b71b` (aserciones reales). Hash Git del test final cotejado con ejecución local: `ef0b32c65a9bef98737c66cfb17db56628d8258a`.

### Ejecución reproducible en módulos cotejados por hash

Carpeta local: `/mnt/data/detroid10`. No hubo acceso HTTP/DNS a GitHub desde el shell, por lo que se reconstruyeron sus archivos de texto desde GitHub connector y se verificaron con `git hash-object` antes de la regresión. **Los seis módulos computacionales cotejados son exactamente los existentes en la rama**, no dobles:
- `engine.ts` = `c39e8338ec4011bb26877fd21563c11308b58c10`
- `campaign.ts` = `6782f186aebbce82c0ba4899b1e96302e4e62ccd`
- `causal-analysis.ts` = `9224b932598984619bf03d35026b04ec73db8aaa`
- `saved-comparison.ts` = `84dccdb61955ad157dabf3ef94d50f4e1d4e38e3`
- `comparison-snapshot.ts` = `8b69ce91897357b293ec1f2bbef2f9e67969b358`
- `saved-comparison-service.ts` = `15db4f9ba5e745a5efeb8e73e2508b278d3e4126`

Pruebas existentes copiadas **exactamente** y cotejadas:
- `detroid-saved-comparison.test.mjs` (8) SHA `0a2c66b18bfcad9283721db85eda58b8fffb0eee`.
- `detroid-saved-comparison-service.test.mjs` (10) SHA `cb98a37c4e91217e633abf90d420ddf473043860`.
- `detroid-comparison-snapshot.test.mjs` (12) SHA `f77d8f626706bd5e9e19cafa1efae9ddaeb1edbf`.
- `detroid-comparison-snapshot-structure.test.mjs` (8) SHA `901721585561d4757ee6a34dd707bed70791b9f5`.
- `detroid-comparison-snapshot-service.test.mjs` (6) SHA `d90b081ec3a3a469f021ec4c54505d47e18cdf93`.
- `detroid-comparison-policy-hardening.test.mjs` (9), **modificado en este bloque**, SHA `ef0b32c65a9bef98737c66cfb17db56628d8258a`.

**Resultado final:** `node --experimental-strip-types --test tests/detroid-saved-comparison.test.mjs tests/detroid-saved-comparison-service.test.mjs tests/detroid-comparison-policy-hardening.test.mjs tests/detroid-comparison-snapshot.test.mjs tests/detroid-comparison-snapshot-structure.test.mjs tests/detroid-comparison-snapshot-service.test.mjs` → **53 PASS / 0 FAIL**, registrados en `/mnt/data/detroid10/full53.log`.

**Typecheck focalizado PASS**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/engine.ts lib/detroid/campaign.ts lib/detroid/causal-analysis.ts lib/detroid/saved-comparison.ts lib/detroid/comparison-snapshot.ts lib/detroid/saved-comparison-service.ts`. Inicialmente el arnés marcó `TS2345` porque el **stub local de solo tipos** para `attempt-service.ts` declaraba `scenario():{id,version}` en vez del `Scenario` real. Se corrigió **exclusivamente ese stub local** según los tipos reales de GitHub y typecheck = PASS. El archivo real `attempt-service.ts` no se alteró.

### Límites de la certificación

Esta regresión **ya no sustituye engine, scenario, causal analysis ni saved comparison**. El `attempt-service.ts` dentro del arnés sigue reducido a sus **tipos** porque el servicio importa `Actor`, `Attempt`, `Dependencies` solo con `import type`. El arnés no contiene la aplicación completa ni valida HTTP, autenticación JWT real, SQL/RLS, atomicidad transaccional o interfaz Android. Faltan el `npm test` íntegro, `npm run typecheck` global, `npm run build`, CI y QA con base PostgreSQL. El defecto resuelto era del **fixture de prueba**, no del algoritmo empresarial.

**Entrega técnica:** nuevo umbral de evidencia con **53/53 regresiones con cálculo y comparador verdaderos**, commits aislados, sin fusionar ni desplegar. **Detroid base 27% conservado, ampliado N/D.**


## Bloque 11 — regresión del ciclo de vida entre servicios (2026-10-27)

**Objetivo:** comprobar, con la implementación auténtica de `attemptService`, que los intentos **creados, desarrollados, terminados y renombrados** pueden compararse mediante `savedComparisonService` respetando CAS, revisiones, usuario activo, autorización de ambos y separación multiempresa. No se duplicó motor ni se modificó el servicio central.

### Rama y restricciones

- Rama exclusiva: `feat/detroid-chat-01-motor`, creada originalmente desde `detroid@fd8be3ca651be71040e143ce688a525cc404cf45`.
- PR #262 continúa **DRAFT** y fuera de este trabajo; sin fusión, despliegue, escritura SQL, cambios en Stripe, Supabase remoto o `main`.
- Archivo añadido: `tests/detroid-attempt-comparison-lifecycle.test.mjs`. Commit `8dbb0e33015a21867483623bc309b03fcc40927c`.
- Blob Git del archivo nuevo: `0e3d5e59f420a535d611c8ab3a932457bc92fc9e`, cotejado en el entorno local con `git hash-object` y con GitHub `fetch_file`: **coincidencia exacta**.

### Diez nuevas pruebas de integración

1. Dos intentos iniciados y terminados **mediante `attemptService.start/submit`** son comparables; se verifica el delta real de capacidad `25 → 40`, alineación de secuencia y efecto diferido observado.
2. No se comparan dos intentos mientras uno siga incompleto, aun cuando el otro ya terminó.
3. `attemptService.rename` incrementa la revisión; el comparador rechaza la revisión anterior sin cambiar comandos y acepta la nueva.
4. Un reintento idempotente de `submit` no agrega escritura ni incremento de revisión.
5. Intentos corporativos, incluso si el usuario es propietario o un líder tiene lectura, quedan fuera de la política de **comparación personal**.
6. Un actor distinto o inactivo no puede comparar ambos registros.
7. Revocar la lectura impide la comparación.
8. La política de comparación ausente o denegada falla de forma cerrada.
9. Dos decisiones en carrera sobre la misma revisión no generan escritura de última llegada (`compareAndSwap` simulado).
10. Dieciséis comparaciones de solo lectura concurrentes devuelven el mismo resultado sin alterar datos persistidos ni realizar escrituras.

### Evidencia local

- Se reconstituyó `/mnt/data/detroid11` a partir de fuentes consultadas en GitHub, y se cotejó el hash Git de `lib/detroid/attempt-service.ts` con la rama: **`dfb69b45c796862bad9573f39b07b33186fb01db`**. El archivo y su `attemptService` son **exactos**, no un stub.
- Se copió `lib/detroid/retrospective.ts` también exacto, hash **`9e19e4e7f973b38201217d9bde85be80bc09864e`**. Motor, escenario, análisis causal, comparador, servicio comparador y huella proceden del corte exacto utilizado en el bloque 10.
- Se recuperó `tests/detroid-attempt-service.test.mjs` original, blob exacto **`0f1c7223c8646b613c82113814f9d2ff1ad7c72a`**.
- **PASS 10/10** para el test nuevo con ciclo de vida real y servicio real de comparación.
- **PASS 8/8** para el test original de `attemptService`, incluidos CAS, lectura de líderes, revocaciones, retrospección y exploración autorizada.
- **PASS 71/71** para los ocho archivos `tests/detroid-*.test.mjs` presentes en el arnés (53 regresiones del bloque 10 + 8 originales de `attemptService` + 10 de ciclo de vida), `node --experimental-strip-types --test tests/detroid-*.test.mjs`, sin fallos. Log `/mnt/data/detroid11/combined.log`.
- **PASS** `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/attempt-service.ts lib/detroid/saved-comparison-service.ts lib/detroid/saved-comparison.ts lib/detroid/retrospective.ts lib/detroid/causal-analysis.ts lib/detroid/comparison-snapshot.ts`. En primera ejecución junto a test la llamada excedió el timeout de shell; se repitió **por separado** y terminó `exit=0`.

### Limitación explícita y entrega a Frente 6

- El arnés usa **implementaciones originales y verificadas por hash** de los servicios principales de `attemptService`, comparación, motor y retrospectiva. Los módulos auxiliares no ejercitados en estas rutas (`attempt-list`, `academic-feedback`, `evidence-candidates`, `academic-evidence`, `practice-actions`) se sustituyeron localmente; en particular `practiceActions` retorna `[]`, por lo que este QA **no** certifica las tarjetas de práctica, recibos académicos ni rutas de listas/feedback.
- El repositorio de pruebas se simula con `Map`, `structuredClone` y compare-and-swap lógico; no es PostgreSQL y no prueba RLS, aislamiento transaccional ni disponibilidad en producción.
- `attemptService` y `savedComparisonService` siguen siendo servicios independientes con una capa adaptadora confiable como obligación de integración. **No añadir un permiso de comparación a los intentos corporativos por conveniencia**.
- **NOT RUN**: 30+ tests Detroid completos, `npm test` global, `npm run typecheck` global, `npm run build`, CI del commit, RLS/Postgres/Supabase remoto, API autenticada y QA PC/Android.
- **Estado:** test de integración cruzada disponible para cherry-pick/reconciliación en rama del Frente 6. No fusionar directamente a `detroid` o `main`. No certificado ni listo para producción. Detroid base **27% conservado**, ampliado N/D hasta corte de calidad integral.


## Bloque 12 — frontera privada de autorización para auditoría causal (2026-10-27)

**Alcance y aislamiento:** rama `feat/detroid-chat-01-motor`; PR #262 `detroid` continúa **DRAFT**, sin modificación directa. Sin merges, API Next.js, UI, SQL, cambios remotos en Supabase, Stripe ni producción. Base inicial `fd8be3ca651be71040e143ce688a525cc404cf45`.

### Falta de integración identificada

`auditObservedCausality(scenario,commands)` (bloque 4) es un cálculo puro y correcto, **pero no autoriza el acceso al historial**: si una futura API le enviara comandos del cliente, el análisis carecería de la frontera de autorización necesaria. Se creó un servicio privado de lectura antes de que Frente 6 lo exponga mediante un adaptador backend.

### Código entregado

- **Nuevo** `lib/detroid/causal-audit-service.ts`: `causalAuditService(deps).audit(actor,{attemptId,expectedRevision}):Promise<CausalAudit>`.
- La solicitud solo admite ID de intento y revisión esperada; actor, comandos, política, resultados, escenario y acceso deben provenir de dependencias confiables del **servidor**.
- **Política por defecto: denegación.** Exige `allowCausalAudit` y retorno estrictamente `true` en dos comprobaciones.
- Autoriza únicamente intento **personal**, del propietario verificado, con lectura explícita `true` y revisión exacta. Responde `NOT_FOUND` para faltantes, ajenos o corporativos; jamás convierte la auditoría en permiso de organización.
- Obtiene escenario/versionado confiable desde el registro. Relee el intento y compara su huella estructural original para detectar cambios en historiales/metadatos mientras esperaba política/escenario.
- Después de la segunda evaluación de política vuelve a comprobar actor activo, propiedad personal, permiso vivo de lectura y huella. Solo entonces invoca el motor puro `auditObservedCausality`, que rechaza intentos incompletos, métricas no finitas y trazas inconsistentes. No realiza escrituras.
- El DTO es el `CausalAudit` v1 existente: únicamente efectos **observados** de la simulación, sin texto libre de `reason`, `requestId`, reglas futuras ni evidencia de competencia/certificación.

### Nuevas pruebas

- **Nuevo** `tests/detroid-causal-audit-service.test.mjs` con **12 pruebas**:
  1. auditoría autorizada idéntica a `auditObservedCausality` y `replay`;
  2. ausencia de política;
  3. valores truthy no booleanos en ambas llamadas de política;
  4. rechazo de intento de tercero, ausente, corporativo o actor inactivo;
  5. `read` distinto de `true` y revocación de lectura después de la última política;
  6. entrada malformada o revisión obsoleta;
  7. intento incompleto;
  8. escenario con identidad incorrecta;
  9. modificación de referencia mutable entre lecturas;
  10. alteración de decisiones en la política final;
  11. desactivación de actor durante evaluación asíncrona;
  12. 16 auditorías concurrentes read-only sin mutaciones.
- **PASS 12/12** test nuevo con código real de cálculo; **PASS 83/83** regresión focalizada local (`node --experimental-strip-types --test tests/detroid-*.test.mjs` desde `/mnt/data/detroid11`), ahora nueve archivos disponibles en esa copia; no equivale a los 30+ tests Detroid del repositorio.
- **PASS typecheck focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/causal-audit-service.ts lib/detroid/saved-comparison-service.ts lib/detroid/attempt-service.ts lib/detroid/causal-audit.ts`. La primera ejecución acoplada a las 83 pruebas excedió tiempo de shell; corrida **por separado** terminó `exit 0`, salida vacía.
- Archivos base cotejados con blobs originales GitHub: `engine.ts c39e8338...`, `campaign.ts 6782f186...`, `causal-analysis.ts 9224b932...`, `causal-audit.ts 32411270...`, `attempt-service.ts dfb69b45...`, `comparison-snapshot.ts 8b69ce91...` y `saved-comparison-service.ts 15db4f9b...`, entre otros. El arnés **sí usa el motor de replay y el auditor causal reales**.
- Las nuevas fuentes publicadas en GitHub coinciden por `git hash-object` con las ejecutadas:
  - `lib/detroid/causal-audit-service.ts` = `c6615b232905bc847c8dc567ff58f2db6b96b412`.
  - `tests/detroid-causal-audit-service.test.mjs` = `9fb38425f05e6ceae2dc91358f20f3c74f7b7244`.
- Commits: `649274c4ddca443afdaf9082dfdb53a4d0405c2a` (servicio) y `862dc5bef10ff21bbd8ba3eb3beaf6060e2172aa` (tests).

### Contrato pendiente de Frente 6 y limitaciones

1. Consumir `causalAuditService(deps).audit(verifiedActor,{attemptId,expectedRevision})` **solo dentro del servidor**; nunca recibir `Actor`, `Scenario`, `commands` ni permiso `allowCausalAudit` desde el cliente.
2. Implementar `repository.read` y `access` con sesiones firmadas, consultas RLS de PostgreSQL y control de membresía vigente. La política `allowCausalAudit` debe ser independiente de la de comparaciones y default-deny.
3. **NO existe snapshot transaccional**: relecturas y huellas solo reducen ventanas de carrera; se necesita transacción de lectura consistente y validación de revocación concurrente. `scenario` debe ser inmutable o estar fijado por versión.
4. La salida no debe guardarse en caches compartidas; si se crea API privada, exigir `Cache-Control:no-store`, errores no reveladores y pruebas de autorización. No usar resultado para otorgar dominio, independencia ni certificados.
5. **NOT RUN**: checkout/CI global, `npm test` completo, `npm run typecheck` global, `npm run build`, tests RLS reales, migraciones, validación HTTP en sesión real ni web/Android. Algunos módulos auxiliares de `attemptService` no ejercitados se sustituyen localmente en la copia de QA, pero la auditoría y sus dependencias ejecutadas son copias exactas.

**Resultado:** módulo candidato de seguridad y nueva frontera de lectura verificados por pruebas focalizadas, aún sin integración productiva. **Detroid base 27% conservado; alcance ampliado N/D** hasta QA integral y reconciliación por Frente 6.


## Bloque 13 — autorización de exploraciones personales (2026-10-27)

**Estado de partida**: rama `feat/detroid-chat-01-motor` con 43 commits sobre `detroid@fd8be3ca651be71040e143ce688a525cc404cf45`; PR #262 DRAFT. No hay cambios en `detroid`, `main`, Stripe, Supabase remoto, API, web o Android. La funcionalidad **no** queda activada.

### Riesgo detectado y solución

`presentExploration(scenario,original,input,allowed)` y `explore` son funciones puras y no validan el dueño del intento; además, la presentación **contiene el texto libre** `decision.reason` para las decisiones ya recorridas. Por lo tanto, una futura API que invocara esta proyección sin autorizar primero al actor expondría narrativas privadas. El permiso `allowed:boolean` no debe proceder del cliente.

Se añadió **`lib/detroid/exploration-presentation-service.ts`**:
- `explorationPresentationService(deps).explore(verifiedActor,{attemptId,expectedRevision,exploration:{forkSequence,commands}})`.
- `Actor`, `Scenario`, historial original y política salen de dependencias confiables del servidor; únicamente el ID, revisión y comandos **hipotéticos** de la alternativa provienen de la solicitud. Las alternativas se validan de nuevo en el motor existente; **jamás se escriben** en los intentos guardados.
- Exige `actor.active === true`, identidad válida, intento **personal y propio**, permisos vivos estrictos `read===true` **y** `decide===true` en ambas lecturas y en una tercera verificación; y `deps.allowExploration` explícita con dos respuestas booleanas `true`. El acceso corporativo y ajeno falla como `NOT_FOUND`. La política ausente deniega `EXPLORATION_FORBIDDEN`.
- Verifica revisión y escenario/versionado de fuente confiable, captura `comparisonSnapshot(first)`, relee el intento y verifica la huella **después** de las llamadas a política. Si cambia el actor, revisión o historial en ese intervalo, deniega antes de proyectar.
- La salida reutiliza `ExplorationPresentation.schemaVersion=1`, agregando `id` y `revision` del intento autorizado. Muestra exclusivamente la ruta ya recorrida, opciones **actuales** y diferencias de métricas **solo** cuando termina la ruta alternativa.
- Límites preliminares antes de lectura: ID válido, revisión entera segura no negativa, `forkSequence` entero seguro positivo y máximo 1024 comandos alternativos. La validación semántica adicional permanece en `explore`/`replay`, que tienen límites ligados al escenario. Sin certificación automática (`grantsIndependentEvidence:false`).
- **Diferencia crítica de privacidad**: esta proyección sí incluye `reason` de decisiones recorridas. No confundir con `comparisonPresentationService`, que redacta textos de razones. Se requiere uso exclusivo del propietario antes de implementar cualquier vista para líderes de equipos.

### Pruebas y evidencia de procedencia

Archivo nuevo: **`tests/detroid-exploration-presentation-service.test.mjs`** con **13 pruebas** de: apertura de alternativas sin spoilers, recorrido terminado, política denegada o no booleana, intento ajeno/corporativo, permisos `read+decide`, actor revocado/mutado, validación temprana, revisión/escenario obsoletos, intentos incompletos, carrera de revisión, mutación de historial durante política final, alternativas inválidas/idempotencia y 16 exploraciones read-only concurrentes.

- **PASS 13/13**: `cd /mnt/data/detroid13 && node --experimental-strip-types --test tests/detroid-exploration-presentation-service.test.mjs`.
- **PASS focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/exploration-presentation-service.ts lib/detroid/engine.ts lib/detroid/campaign.ts lib/detroid/retrospective.ts lib/detroid/exploration-presentation.ts lib/detroid/comparison-snapshot.ts`. Inicialmente un stub local de `practiceActions` sin argumento dio un error de tipos. Su firma **se corrigió solamente en el arnés**, sin cambiar el repositorio, y el typecheck final terminó PASS.
- El arnés contiene los archivos **idénticos por blob Git SHA** a los reales del repositorio:
  - `engine.ts`: `c39e8338ec4011bb26877fd21563c11308b58c10`
  - `campaign.ts`: `6782f186aebbce82c0ba4899b1e96302e4e62ccd`
  - `retrospective.ts`: `9e19e4e7f973b38201217d9bde85be80bc09864e`
  - `exploration-presentation.ts`: `bf49831a89a73ab200bcbfae061f0567bbef5aaf`
  - `comparison-snapshot.ts`: `8b69ce91897357b293ec1f2bbef2f9e67969b358`
- **Dos archivos nuevos**, confirmados en GitHub por SHA idéntico al resultado local `git hash-object`:
  - `exploration-presentation-service.ts`: `1ecf2eca532b53049bc8d176b1754f6d9265b395`
  - `detroid-exploration-presentation-service.test.mjs`: `eef6e84519a953d1e6195a11f19ed5c798417c6f`
- Commits: `236de361f85a7fe8f9fab4ab58685f0b5ce48aa6` (servicio) y `9ebea12867bdf073156d4c76052f53c373c4554b` (pruebas).

### Límite de alcance / contrato para Frente 6

El arnés reemplaza **solo** el módulo importado como `import type` (`attempt-service.ts`) por declaraciones de tipos compatibles y usa una implementación local vacía de `practiceActions`; no prueba la creación de tarjetas de práctica. Los módulos de decisión, retrospectiva y presentación realmente ejercitados coinciden con GitHub por SHA. **No se ha ejecutado** el checkout completo, `npm test`, `npm run typecheck` global, build Next, CI, HTTP con JWT, transacciones PostgreSQL/RLS, navegación web ni Android.

Las dobles lecturas y huellas **NO** constituyen una transacción consistente. Frente 6 debe implementar el adaptador PostgreSQL con RLS/membresía actual, políticas expresas `allowExploration`, sesión firmada, control de caché `no-store`, prueba de revocación concurrente y manejo de errores que no revele existencia de registros ajenos. La API privada debería aceptar únicamente el esquema `SavedExplorationRequest` y jamás serializar el `Scenario` completo.

**Estado**: candidato aislado en Frente 1, listo para revisión y reconciliación, **no integrado, no certificado y no desplegado**. El porcentaje base de Detroid permanece en **27%** (sin nueva medición), alcance ampliado N/D.


## Bloque 14 — revocación final del permiso de comparación (2026-10-27)

**Objetivo:** corregir una ventana de autorización en el comparador personal de dos intentos. Continuar exclusivamente en `feat/detroid-chat-01-motor`, sin editar `detroid` (PR #262 DRAFT), `main`, Supabase remoto, Stripe, API, Android o producción.

### Defecto verificado con prueba roja

El anterior `savedComparisonService` comprobaba permisos `deps.access` durante la **primera y segunda** lectura del repositorio, pero posteriormente esperaba una **segunda llamada asíncrona** de `deps.allowSavedComparison`, sin volver a comprobar los permisos de ambos intentos. Si la última política causaba revocación de lectura, el servicio podía devolver `compareSavedAttempts` pese a que el acceso ya era falso. La comparación final `comparisonSnapshot` detectaba cambios en el objeto `Attempt`, pero no una revocación externa de permisos. Además `actor.active` se evaluaba por truthiness, y la identidad original del actor no quedaba capturada.

Se construyó una prueba que **falla en el archivo original exacto**:
- Servicio previo de la rama, blob SHA `15db4f9ba5e745a5efeb8e73e2508b278d3e4126`: **1 PASS / 7 FAIL**, exit=1 en `/mnt/data/detroid14/red.log`.
- Seis fallos cubren revocación tardía en cada intento, respuesta `read` no booleana, desactivación del actor, alteración del historial en callback final y estado `active='yes'`. Otro fallo era la expectativa de ejecutar seis comprobaciones `access` (la versión anterior ejecutaba solo cuatro).
- Se restauró inmediatamente el servicio corregido después de la ejecución negativa. Ninguna prueba roja se ejecutó en producción ni mediante CI.

### Código modificado y tests nuevos

**`lib/detroid/saved-comparison-service.ts`**:
1. Exigir `actor.active===true` y capturar `actorId` original, usado en propiedad de ambos intentos.
2. Tras cada verificación de `deps.access`, comprobar que actor e identidad se mantienen.
3. Después de segunda autorización `allowSavedComparison`, realizar una **tercera evaluación de `deps.access(actor, attempt)` para ambos intentos** y denegar como `NOT_FOUND` si cualquiera ya no entrega `read===true`.
4. Tras esa evaluación asíncrona, repetir condiciones de actor activo, identidad y propiedad, revisión y huella de los dos objetos antes de proyectar el cálculo puro.
5. Mantener `SavedComparisonInput`, nombre y forma del contrato de salida. No introducir sistema duplicado, migración ni API.

**`tests/detroid-comparison-final-access.test.mjs`**: ocho pruebas, incluyendo dos revocaciones independientes, `read:'yes'` en acceso final, desactivación durante callback de acceso, mutación de historial sin cambio de revisión, `active:'yes'`, salida positiva sin escrituras y doce comparaciones read-only concurrentes.

Commits aislados:
- `00f1259647adcb992a079d12aab6643fcf01fb16` — pruebas de regresión.
- `2b522b3d31c345b76579dca84e39edfc68dd3f78` — cierre de ventana de acceso final.

### QA focalizada reproducible en esta sesión

Arnés local `/mnt/data/detroid14`, Node v22.16 y TypeScript v5.8.3:
- **PASS 8/8**, `node --experimental-strip-types --test tests/detroid-comparison-final-access.test.mjs` después del parche; 0 FAIL, `/mnt/data/detroid14/green.log`.
- **PASS TypeScript focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/saved-comparison-service.ts`.
- **Verificación con SHA exacto** de archivos publicados contra los realmente ejecutados:
  - Servicio **nuevo** `1f1e3b7288df75de3aad9df699211f7fab7961d4`.
  - Pruebas nuevas `9c4fcb723eac4c25b902cd6a0f020c35de8866dd`.
  - Helper real `comparison-snapshot.ts` `8b69ce91897357b293ec1f2bbef2f9e67969b358`.
- **Limitación importante**: el arnés de esta sesión ejecuta el **servicio real idéntico a GitHub** y el **helper real de huellas**, pero usa **declaraciones auxiliares de tipo** para `attempt-service`, un pequeño `FIRST_CHAPTER` local solo con identidad/versionado y un **doble de `compareSavedAttempts`** que devuelve métricas ilustrativas. Por tanto, el resultado rojo/verde **prueba la secuencia y control de acceso**, **no** la aritmética del motor ni el funcionamiento de la suite completa del repositorio. Las regresiones focalizadas de turnos anteriores no se han reejecutado en esta sesión.
- **NOT RUN**: `npm test`, `npm run typecheck` y `npm run build` completos, GitHub Actions CI de este SHA, PostgreSQL/RLS en servicio real, pruebas de sesión JWT, fronteras HTTP y aplicaciones web/Android.

### Entrega al Frente 6

`savedComparisonService(deps)` exige ahora **tres** revisiones de permisos por cada registro, sin que ello signifique consistencia transaccional: una revocación posterior a la última consulta aún puede ocurrir. Reconciliar en `feat/detroid-chat-06-integracion`; diseñar transacción de lectura y autorización de base de datos con RLS, claves de versión estables y pruebas reales de revocación concurrente. **No exponer `compareSavedAttempts` directamente**: contiene texto libre `reason`. Usar servicio autorizado más `comparisonPresentationService` (DTO minimizado). No activar pagos, certificaciones ni funcionalidades públicas.

**Estado:** corrección aislada y regresión roja/verde ejecutada, sin certificación integral ni despliegue. **Avance base Detroid: 27% conservado; alcance ampliado N/D**.


## Bloque 15 — matriz de autorización cruzada de tres servicios (2026-10-27)

**Rama**: `feat/detroid-chat-01-motor`, creada originalmente desde `detroid@fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 permanece DRAFT; no se escribe en `detroid`, `main`, producción, Stripe, Supabase remoto ni en archivos de los demás frentes.

### Hallazgo y parche confirmado mediante rojo/verde

Al contrastar `savedComparisonService`, `causalAuditService` y `explorationPresentationService`, se encontró una inconsistencia: el servicio de **auditoría causal** comprobaba `!actor?.active` (verdadero/no verdadero) tanto antes de leer como después de las políticas asíncronas. Un adaptador defectuoso podría asignar `actor.active='yes'`, valor truthy diferente de `true`, y permitir auditoría en lugar de denegar. Las otras dos entradas privadas exigían `actor.active===true`.

**Corrección mínima en** `lib/detroid/causal-audit-service.ts`: la lectura inicial y las dos verificaciones finales exigen `actor.active===true` estrictamente. Sin cambios de la interfaz, políticas, algoritmos de efectos o API. No se introduce abstracción paralela.

- **Versión anterior exacta** `causal-audit-service.ts` SHA `c6615b232905bc847c8dc567ff58f2db6b96b412`: **10/11 PASS, 1 FAIL** con la matriz nueva (`/mnt/data/detroid15/red.log`, exit=1). El fallo concreto fue el caso de `actor.active` truthy no booleano.
- **Versión corregida exacta** SHA `620c0906fb168acc89f6fa87ae071d91345a1bc6`: **11/11 PASS, 0 FAIL** (`/mnt/data/detroid15/green.log`, exit=0).
- Commit del parche: `28cf89f6d40e75dbe4870a9b07d6276644c3c2b5`.

### Matriz compartida, distinta de una nueva funcionalidad comercial

**Nuevo archivo** `tests/detroid-private-boundary-matrix.test.mjs`, 11 pruebas sobre las **tres fronteras privadas auténticas**, usando el mismo repositorio simulado con propiedad y políticas independientes:
1. propietario personal autorizado obtiene respuestas para comparación, auditoría y exploración, sin escrituras;
2. actor inactivo o `active` truthy no booleano denegado antes de leer;
3. otro propietario, intentos corporativos y cuentas de tercero no revelan registros;
4. política específica deshabilitada no otorga ni revoca implícitamente las otras;
5. ambas consultas de política exigen `true` estricto, nunca `'yes'`, número u objeto;
6. revocación de lectura en la última política deniega en las tres fronteras;
7. permiso `decide` solo es necesario para exploración, no para auditoría o comparación;
8. revisión persistida obsoleta rechazada uniformemente;
9. modificación de comandos en referencias reutilizadas, con la misma revisión, bloqueada;
10. cambio de identidad durante última política rechazado;
11. ocho rondas concurrentes con tres lecturas por ronda (24 operaciones) conservan el repositorio y las salidas deterministas.

**Commit de pruebas** `07c839bb146099a22eca68714a38cefb5d7cb542`; SHA Git del nuevo test, publicado y comparado con local: `c24bbde260e60de2c6b75aee474f365a948ea178`. SHA de la corrección también cotejado en GitHub: `620c0906fb168acc89f6fa87ae071d91345a1bc6`.

### Evidencia y alcance veraz

- Carpeta `/mnt/data/detroid15` con Node 22.16 y TypeScript 5.8.3.
- **PASS 11/11** `node --experimental-strip-types --test tests/detroid-private-boundary-matrix.test.mjs`.
- **PASS** `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/saved-comparison-service.ts lib/detroid/causal-audit-service.ts lib/detroid/exploration-presentation-service.ts`.
- **Origen auténtico verificado por SHA**: `saved-comparison-service.ts` (blob `1f1e3b7288df75de3aad9df699211f7fab7961d4`, actualizado bloque 14); `causal-audit-service.ts` corregido; `exploration-presentation-service.ts` (blob `1ecf2eca532b53049bc8d176b1754f6d9265b395`); `comparison-snapshot.ts` (blob `8b69ce91897357b293ec1f2bbef2f9e67969b358`).
- **Limitación crucial**: el arnés emplea los **tres servicios de autorización y huella idénticos a GitHub**, pero sustituye **localmente** `saved-comparison.ts`, `causal-audit.ts`, `exploration-presentation.ts`, `campaign.ts` y las declaraciones `attempt-service.ts`. Por ello el verde valida controles, políticas, revisiones, simultaneidad y lectura, **NO** cálculos causales, narrativa, salida final UI ni ejecución real de base de datos. No afirmar 11 pruebas E2E.
- **NOT RUN** en este bloque: suite focalizada anterior de 83/83, suite completa de los 30+ tests Detroid, `npm test`, `npm run typecheck` global, Next build, CI, transacciones PostgreSQL/RLS, JWT, web/Android. No se revisó seguridad HTTP ni se desplegó.

### Handoff inmediato a Frente 6

Los tres servicios ahora exigen `actor.active===true`. La matriz puede correr como regresión aislada sobre el checkout del repositorio sin el arnés parcial. En integración real, registrar el SHA, ejecutar los tests originales del motor junto a esta matriz y probar con usuario propio, usuario ajeno y empresa distinta en un PostgreSQL de QA con RLS. Requerir transacciones consistentes para asegurar que autorización, lectura y proyección comparten un corte de datos; el doble `read` con huellas **no** sustituye una transacción ni una garantía contra revocaciones futuras. La exploración revela justificaciones privadas, por lo que conservar autorización de propietario y `decide`. El comparador que entrega la UI debe pasar siempre por `comparisonPresentationService` para redactar los textos.

**Resultado:** incoherencia de autenticación corregida y regresión compartida publicada; sigue pendiente integración y QA integral. Indicador base Detroid **27% conservado**, ampliado N/D, sin incremento arbitrario.


## Bloque 16 — handoff selectivo con Frente 6 y reconciliación basada en árboles Git (2026-10-27)

**Misión cumplida en este bloque:** detener la duplicación de código y preparar una ruta de integración precisa y auditable. No se editó `feat/detroid-chat-06-integracion`, `detroid` ni `main`. El PR #262 se mantiene DRAFT; cero despliegues, cero migraciones, sin modificar Stripe o producción.

### Cortes exactos inspeccionados (solo lectura)

- Base principal `detroid`: `fd8be3ca651be71040e143ce688a525cc404cf45`.
- Fuente Frente 1 previa al manifiesto: `6c8a363f94fbf1f8e49c3aba451bfc3ce8d3ec65` (52 commits por delante de la base).
- Rama propietaria de integración, Frente 6: `c887e158fea1507315d1b719d70140f016e52a84` (351 commits por delante de la base al observarla).
- Método: `git/trees/{SHA}?recursive=1` de GitHub para las **tres ramas**, con respuesta **no truncada** (3185 / 3213 / 3365 elementos respectivamente). Se compararon los SHA de blobs, nunca nombres similares o declaraciones de estado.
- De los **29 archivos** modificados/agregados en Frente 1 frente a `detroid`: **20 idénticos** en Frente 6, **5 ausentes** y **4 divergentes**. Son estados de archivos, **no un nuevo porcentaje de avance del producto**.

### Archivo ejecutable para revisión humana y reproducibilidad

Se añadió `docs/detroid/chat-workstreams/01-handoff-06.json`, un manifiesto **de solo lectura** con los 29 paths clasificados, SHA de origen/destino para cambios necesarios, acciones de reconciliación, advertencias y cabezales observados. Commit:

- `a462834953032840303d54a166c4677b987222d7` — manifiesto congelado en rama 01.
- Blob Git exacto del manifiesto `0c73e027f8b8c44383ca5e34f963b54098958a84`.
- Validación reproducida con tres consultas reales de GitHub y 76 aserciones estructurales y de hashes: **PASS 76/76**, inventario **20/5/4**, sin duplicados ni omisiones. La prueba comprueba explícitamente que el test de integración de Frente 6 queda protegido frente a un overwrite.
- El manifiesto es un **snapshot de dos SHA inmutables**, no afirma que las ramas se mantengan congeladas indefinidamente. Si alguna rama avanza, volver a obtener los trees y **recalcular** antes de escribir.
- GitHub Combined Status del último commit de Frente 6 y del manifiesto de Frente 1 devolvió **0 estados**. Eso significa ausencia de evidencia de CI en esa consulta, **no CI aprobado**.

### Resolución selectiva para Frente 6

**Cinco archivos ausentes en rama 06:**
1. `docs/detroid/chat-workstreams/01-motor.md` — incorporar el informe de autoría y QA.
2. `lib/detroid/exploration-presentation-service.ts` — servicio propietario para justificaciones privadas.
3. `tests/detroid-comparison-final-access.test.mjs` — prueba roja/verde de revocación final.
4. `tests/detroid-exploration-presentation-service.test.mjs` — tests del nuevo servicio.
5. `tests/detroid-private-boundary-matrix.test.mjs` — matriz común de comparación, auditoría y exploración.

**Cuatro archivos que NO coinciden (inspección obligatoria):**
1. `lib/detroid/causal-audit-service.ts` — Frente 06: SHA `c6615b23...`; Frente 01: `620c0906...`. Importar comprobación estricta `actor.active===true` del bloque 15.
2. `lib/detroid/saved-comparison-service.ts` — Frente 06: `15db4f9b...`; Frente 01: `1f1e3b72...`. Importar revalidación final de acceso de **ambos** intentos tras la última política, del bloque 14.
3. `tests/detroid-comparison-policy-hardening.test.mjs` — Frente 06: `c58b6ac2...`; Frente 01: `ef0b32c6...`. El test positivo de 06 utiliza un objeto `Scenario` ficticio incompleto `{id:'sample',version:1}`; el test de Frente 01 usa el `FIRST_CHAPTER` real y aserciones de métricas y consecuencias. **Reconciliar este fixture antes de afirmar suite PASS**.
4. `tests/detroid-integration-contracts.test.mjs` — Frente 06: `bffd3cfc...`; Frente 01: `58fafa72...`. **NO reemplazar el archivo de 06:** ha evolucionado a pruebas reales que recorren otros frentes. Si las 12 pruebas originales de Frente 01 aportan cobertura distinta, importarlas renombradas a una ruta adicional **solo** tras revisar duplicaciones.

**Veinte archivos coincidentes:** los módulos de cálculo, redacción de comparación, instantáneas, retrospectiva y gran parte de las pruebas **ya están** en 06. No copiarlos ni generar nuevos commits redundantes.

### Pasos recomendados para integración bajo autoría del Frente 6

1. Volver a leer el HEAD del Frente 6 y los SHA de los 9 paths afectados; abortar aplicación automática si no coinciden con el manifiesto.
2. Aplicar cambios **en la rama exclusiva 06**, no desde Frente 1, por su responsable de integración. Preservar todo el trabajo de contenidos, competencias, corporativo y widgets.
3. Resolver los tres conflictos de servicio/fixture según historial validado, importar el servicio de exploración y sus tests; preservar el contrato transversal del Frente 6.
4. Ejecutar *todas* las regresiones con los archivos reales, tests de escenarios e integración, typecheck de repo y Next build sobre **el nuevo SHA 06**.
5. Validar sesión/usuario, RLS y aislamiento multiempresa en PostgreSQL de QA, revisión transaccional y fugas de `reason`, pruebas web/Android; hacer una revisión humana y solo entonces proponer una integración al PR #262 manteniéndolo DRAFT.

### Estado y límites reales

Este bloque produce **un diagnóstico preciso + manifiesto verificable**, **no** instala ni integra los 9 paths en Frente 6. Los **76 PASS** verifican completitud del manifiesto y igualdad de hashes; **no son 76 pruebas de software Detroid**. Tampoco se ejecutaron build, full typecheck, CI, PostgreSQL/RLS, web ni Android. Handoff preparado pero **REVIEW_REQUIRED**, jamás automáticamente certificado. Porcentaje base global Detroid **27% conservado**, alcance ampliado N/D. 


## Bloque 17 — verificador Git offline de handoff selectivo (2026-10-27)

**Alcance:** únicamente `feat/detroid-chat-01-motor`. Se mantiene `detroid@fd8be3ca651be71040e143ce688a525cc404cf45` intacto y el PR #262 como DRAFT. Sin escrituras en Frente 6, `main`, APIs, Supabase remoto, Stripe, producción ni CI. Este bloque evita que el manifiesto del bloque 16 se interprete como permiso para copiar código desactualizado.

### Implementación nueva

- **`scripts/detroid-front1-handoff-check.mjs`**: comando offline de solo lectura que examina `refs/remotes/origin/detroid`, `origin/feat/detroid-chat-01-motor` y `origin/feat/detroid-chat-06-integracion` (con fallback a branches locales). Verifica existencia y SHA de ramas, `git merge-base`, inventario de blobs mediante `git ls-tree -r -z`, integridad del esquema y unicidad del manifiesto `docs/detroid/chat-workstreams/01-handoff-06.json`. `execFileSync` usa arrays de argumentos y no invoca shell.
- Conserva el corte congelado de **20 idénticos / 5 ausentes / 4 divergentes** sobre los **29 archivos** originales. Al tratarse de un manifiesto congelado, si el destino `feat/detroid-chat-06-integracion` mueve su HEAD, **BLOCKED** aunque un commit no haya alterado esos blobs: siempre volver a inspeccionar el nuevo estado antes de aplicar archivos.
- Si avanza la rama del Frente 1, advierte `SOURCE_HEAD_MOVED_REVALIDATE_FULL_DIFF` y valida los 29 blobs congelados por SHA; no trata un commit nuevo de documentación/test como incorporación automática a Frente 6.
- Un archivo ausente que aparece o un archivo de código que cambia de SHA fuerza `BLOB_DRIFT`. Una base `detroid` movida bloquea el gate con `BASE_HEAD_CHANGED`. Manifest malformado, rutas inseguras, SHA inválidos, contadores engañosos y entradas duplicadas **fallan cerrados**.
- Emite JSON `REVIEW_REQUIRED` (exit 0) únicamente cuando el snapshot es consistente; emite `BLOCKED` (exit 2) para cualquier desactualización o ausencia de refs. **Ninguna condición produce `certified:true`, `readyForPr262:true` o `canMerge:true`.** Sus `tests/typecheck/build/remoteRls` se mantienen como `NOT_RUN`.
- **No duplica** el gate global `scripts/detroid-workstreams-gate.mjs` creado por Frente 6: este verificador solo protege la reconciliación específica de los 29 blobs Fuente 01 → Destino 06.

### Pruebas reales ejecutadas (fixture Git, no aplicación completa)

- **Nuevo** `tests/detroid-front1-handoff-check.test.mjs`: 11 pruebas con repositorios Git temporales creados y destruidos por cada fixture, abarcando caso limpio, cambio de HEAD fuente no relacionado, cambio de HEAD destino, drift de blob, aparición de archivo faltante, alteración del origen, cambio de `detroid`, manifest adulterado (incluida ruta `src/..`), SHA falsificado, CLI read-only y ausencia de referencia.
- **PASS 11/11**, comando `node --test tests/detroid-front1-handoff-check.test.mjs` en `/mnt/data/detroid17` con Node 22.16.0 y Git 2.47.3. `node --check scripts/detroid-front1-handoff-check.mjs` **PASS**.
- Después de publicar el script se armonizó una variante sintáctica equivalente de construcción de refs en el archivo local, y **se ejecutaron nuevamente los 11 tests contra el archivo de contenido SHA exacto publicado**.
- SHA Git verificados por `git hash-object` local y `GitHub fetch_file` remoto: script `a7eccb5549194be4aac37692ee753da9dd0aa3cd`; prueba `cf8169ca14181a3dafc14ed0c0f10a1e361818c6`.
- Commits: `575d373c8eb3ff48693bb1fb60d3287b05b13287` (checker) y `5d850cc963cfd37d76a6bc99d566d2f452c35c4c` (tests).

### Contraste con GitHub en vivo de este bloque

Se releyeron las tres referencias y los tres árboles originales no truncados, más el manifiesto. **40 comprobaciones de coherencia PASS** adicionales contra inventario `20/5/4` congelado. Frente 6 seguía en `c887e158fea1507315d1b719d70140f016e52a84`; Frente 1 avanzó por adición del checker y tests, sin alteraciones conocidas en los 29 blobs originales. Esas **40 comprobaciones son validaciones de inventario**, no QA funcional de Detroid.

### Instrucciones de ejecución para la integración

Con un checkout Git completo y los refs de lectura correctamente actualizados **por el operador de integración**:

```bash
node scripts/detroid-front1-handoff-check.mjs
node --test tests/detroid-front1-handoff-check.test.mjs
```

El comando del verificador debe ejecutarse desde la copia del Frente 1 o mediante su ruta absoluta con `--repo /ruta/al/checkout --manifest /ruta/al/01-handoff-06.json`. **No hace `git fetch` ni crea refs**; si falta alguno, devuelve BLOCKED. Cuando se incorpore al contexto de la rama 06, preservar el gate global y sus propias pruebas; no sobrescribirlos.

### Alcance de seguridad y entregable

La ejecución en repositorios sintéticos **no demuestra** `npm test` global, `typecheck` integral, `build`, CI del proyecto, JWT, RLS/SQL real, UI ni Android. No se importaron los 5 faltantes ni se resolvieron los 4 conflictos, porque la reconciliación de la rama 06 corresponde al Frente 6; esta herramienta solo verifica el estado antes de esa operación. Una rama limpia supone **REVIEW_REQUIRED**, nunca permiso automático de integración.

**Avance base Detroid: 27% conservado; alcance ampliado N/D.** No desplegar ni dar por certificado al PR #262.


## Bloque 18 — protección de cambios posteriores al manifiesto (2026-10-27)

**Rama de trabajo:** exclusivamente `feat/detroid-chat-01-motor`. Base `detroid@fd8be3ca651be71040e143ce688a525cc404cf45`, PR #262 DRAFT. El HEAD observado de Frente 6 permaneció en `c887e158fea1507315d1b719d70140f016e52a84` mientras se trabajó. Sin fusionar, desplegar, instalar migraciones, consultar SQL remoto, activar rutas ni tocar Stripe.

### Riesgo confirmado en el control de integración

El verificador de bloque 17 emitía la nota `SOURCE_HEAD_MOVED_REVALIDATE_FULL_DIFF`, pero conservaba `status:'REVIEW_REQUIRED'` **para cualquier** cambio de la rama fuente posterior al commit congelado, mientras sus 29 blobs inventariados coincidieran. Así, alguien podía añadir un módulo nuevo a Frente 1 que nunca figuró en el manifiesto, y la herramienta no lo bloquearía. Además, no comprobaba si el commit congelado seguía siendo ancestro del HEAD de origen.

### Solución mínima y determinista

Se modificó **`scripts/detroid-front1-handoff-check.mjs`**, sin cambiar los contratos de negocio:

1. Cuando `sourceHead` difiere de `source.commit`, compara el inventario exacto de cambios con `git diff --name-only -z --diff-filter=ACDMRT <commit-congelado> <sourceHead>`. Requiere una lista realmente comprobada, de lo contrario emite `SOURCE_DELTA_UNVERIFIED`.
2. Comprueba la ascendencia del corte con `git merge-base --is-ancestor`: si hubo reescritura/desvío de historial, `SOURCE_HISTORY_NOT_VERIFIED`.
3. Solo tolera cambios posteriores **no entregables y explícitamente definidos** en `docs/detroid/chat-workstreams/01-motor.md`, `01-handoff-06.json`, `scripts/detroid-front1-handoff-check.mjs`, `tests/detroid-front1-handoff-check.test.mjs`. Cualquier otro archivo nuevo/modificado eliminado, especialmente en `lib/detroid/`, bloquea mediante `SOURCE_UNREVIEWED_CHANGE`, incluso cuando los 29 SHA originales permanecen intactos.
4. Verifica las 29 rutas congeladas **contra el árbol del commit fijado `manifest.source.commit`**, no contra el HEAD de origen movible. Esto evita confundir documentación actualizada con los blobs que realmente se aprobaron para revisión selectiva. La documentación nueva queda fuera del paquete congelado hasta una revalidación específica.
5. Conserva el gate de `DESTINATION_HEAD_CHANGED`, `BLOB_DRIFT`, validación de rutas/SHA, `REVIEW_REQUIRED` ≠ aprobación, `canMerge:false`, `certified:false`, `readyForPr262:false`. No añade ningún comando Git de escritura.

### Pruebas ejecutadas y evidencia

- **16/16 PASS**, `node --test tests/detroid-front1-handoff-check.test.mjs` en copia local `/mnt/data/detroid17` con repositorios Git temporales por test. Cinco nuevos casos cubren: documentación/herramienta permitidas, reporte actualizado separado del paquete congelado, reescritura de historia, delta no verificado y bloqueo del CLI al aparecer un archivo `lib/detroid/` sin inventariar. Se actualizaron las expectativas de pruebas anteriores que antes aceptaban indebidamente `scripts/new-handoff-check.mjs`.
- El primer ciclo de los 16 tests tuvo **13 PASS / 3 FAIL** por fixture (`git add .` incorporaba involuntariamente `handoff.json` a un commit sintético y una aserción usaba el nombre de error previo); tras corregir la preparación, **16/16 PASS** sin cambiar criterios de autorización.
- Sintaxis PASS: `node --check scripts/detroid-front1-handoff-check.mjs`.
- Commits: `3e45d8ed9d826a9f8f307d82ae974f5fbbdd8145` (gate), `f4ae2911664799363ff8e096babdf9fd65e1fb01` (tests).
- Código y test **cotejados por blobs Git en la ejecución y GitHub**: script `29e51ee1a06b92fe9b05faab4c84b9236dad9585`; test `fefa941baebee7058360ddd914cc69a1b19a423e`.
- Se contrastó adicionalmente el origen congelado `6c8a363f94fbf1f8e49c3aba451bfc3ce8d3ec65` contra HEAD actual de Frente 1 con **GitHub compare_commits**: 7 commits nuevos, **4 archivos únicos modificados, todos dentro de la lista exacta permitida** (el informe, el manifiesto y los dos archivos del verificador); ninguna nueva modificación de código de negocio fuera del paquete congelado. Frente 6 y PR #262 DRAFT sin movimientos observados.

### Advertencias obligatorias para Frente 6

El manifiesto sigue siendo un **corte congelado** de los 29 archivos en la fuente original; la versión posterior de este informe no se incorpora automáticamente al paquete. Solo `feat/detroid-chat-06-integracion` debe decidir el traslado de los 5 ausentes y reconciliación de los 4 divergentes. Recalcular el manifiesto si avanzan las rutas de código entregables o el destino. Una `REVIEW_REQUIRED` **jamás** equivale a `READY_TO_MERGE`.

**NOT RUN**: checkout completo y la suite global de Detroid, typecheck Next.js, build, CI, PostgreSQL/RLS, pruebas de sesión JWT, navegador/Android. Estas son pruebas del **protocolo Git de integración**, no del simulador ni del SaaS. Avance base Detroid **27% conservado**, alcance ampliado N/D.


## Bloque 19 — punto único privado de consulta e inventario de reconciliación actualizado (2026-10-27)

**Límites:** desarrollo solamente sobre `feat/detroid-chat-01-motor`; `detroid@fd8be3ca651be71040e143ce688a525cc404cf45` y PR #262 se mantienen DRAFT. Frente 6 sin modificaciones directas. No fusionar, desplegar, crear rutas HTTP, ejecutar SQL remoto, instalar migraciones o modificar Stripe.

### Hallazgo en el estado de integración real

La revisión read-only del Frente 6 (`c887e158fea1507315d1b719d70140f016e52a84`) confirmó que `lib/detroid/server.ts` construye el `attemptService` original mediante `personalDetroidSession`; **no instancia** `comparisonPresentationService`, `causalAuditService` ni `explorationPresentationService`. Tampoco existen esos servicios como funciones visibles en `server.ts`. Esto constituye un **bloqueo de conexión**, no un defecto de sus algoritmos: el código todavía no está instalado como un flujo privado usable mediante sesiones verificadas y adaptación PostgreSQL/RLS.

### Código de integración candidato

- Nuevo **`lib/detroid/private-read-services.ts`** exporta `privateReadServices(deps)`, fábrica server-side sin endpoint HTTP, que compone **los servicios previamente desarrollados**, no reimplementa comparaciones, motor ni autorización.
- Entrada `PrivateReadDependencies` exige repositorio, acceso y escenarios con sus tres políticas opcionales y confiables; cada política ausente **deniega su operación**.
- Superficie pública interna, inmutable con `Object.freeze`: `compare(actor, {leftId,rightId,expectedLeftRevision,expectedRightRevision})`, `audit(actor,{attemptId,expectedRevision})`, `explore(actor,{attemptId,expectedRevision,exploration})`.
- **Privacidad:** la función `compare` **no** llama directamente al comparador bruto; utiliza `comparisonPresentationService` y su DTO `saved_attempt_comparison_presentation` que redacta `reason`, `requestId` y comandos. La exploración **sí puede incluir texto original del propietario**, preserva las comprobaciones de propietario personal y `read+decide`. La auditoría mantiene `requiresReview` y no concede independencia/certificación.
- **Sin conexión productiva:** el actor debe provenir de una sesión del servidor verificada, el repositorio de un adaptador con autorización PostgreSQL/RLS y escenarios de un registro confiable. No reutilizar un `Actor` o policy enviado por el cliente. La fábrica no implementa transacciones, evita duplicar `personalDetroidSession` y no añade ningún endpoint.

### QA focalizada

- Nuevo **`tests/detroid-private-read-services.test.mjs`**, **9 pruebas**: superficie mínima sin raw, políticas ausentes, salida comparativa redactada, auditoría/exploración personales, revocación read, distinción `decide`, actor ajeno/inactivo y organización distinta, revisiones obsoletas, y ocho rondas concurrentes de los tres servicios sin escrituras.
- **PASS 9/9**, `node --experimental-strip-types --test tests/detroid-private-read-services.test.mjs`, arnés `/mnt/data/detroid19` en Node 22.16.0.
- **PASS TypeScript focalizado**, `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/private-read-services.ts` (sin salida; código 0). Una importación de tipo incorrecta de `ComparisonPresentation` fue detectada y corregida **antes del commit**; las corridas finales están en PASS.
- **Limitación:** el arnés usa implementaciones reales SHA-cotejadas de los **servicios de autorización** (comparación, auditoría causal y exploración) y `comparisonSnapshot`, **pero las proyecciones del motor y redacción final son dobles locales**. Se valida la composición, frontera de permisos y forma mínima de salida, **no el motor narrativo/cálculo completo**, ni SQL/RLS real, ni HTTP/Android.
- Los archivos nuevos se comprobaron idénticos por SHA Git en GitHub y el local:
  - `lib/detroid/private-read-services.ts` = `c39fa3a84726259f73269328b22367ebd6f168d4`.
  - `tests/detroid-private-read-services.test.mjs` = `a968c43b5d7379586a496bd3c35f32602ca80a62`.
- Commits: `8926920089fd12113f4ca9c112226422ee77f4c3` (fábrica) y `4764b095555c226989ca91105fb8a46c47d46f21` (tests). 

### Refresco requerido del manifiesto del bloque 16

El gate de bloque 18 **bloquearía correctamente** la fuente si se mantuviera el corte previo, al aparecer nuevos archivos de código. Para corregirlo, se **refrescó el manifiesto** `docs/detroid/chat-workstreams/01-handoff-06.json` sin tocar el destino:

- Nueva fuente congelada: `4764b095555c226989ca91105fb8a46c47d46f21`; destino 06 congelado `c887e158fea1507315d1b719d70140f016e52a84`; `detroid` base `fd8be3ca651be71040e143ce688a525cc404cf45`.
- **34 archivos** modificados/agregados respecto a la base: **20 IN_SYNC, 10 MISSING, 4 DIVERGENT**. Los 10 ausentes incluyen 3 artefactos de protocolo/documentación (informe, manifiesto, gate + test; en realidad 4 documentos/herramientas) y las piezas funcionales/focales todavía no importadas. No afirmar que los 10 son módulos comerciales faltantes.
- Se conservó la decisión **PRESERVE_DESTINATION** para `tests/detroid-integration-contracts.test.mjs` del Frente 6; no sobreescribirlo. Los archivos ya idénticos no requieren nueva copia.
- **88/88 comprobaciones estructurales de hashes PASS** contra los árboles GitHub recursivos y no truncados de los tres SHA; estas comprobaciones certifican el **inventario de entrega**, no la aplicación.
- Commit de actualización del manifiesto: `7bf7f93a1bafd75acffa5681e2a42b20577f9c86`. Su contenido actualizado queda excluido de entrega automática por la propia disciplina del manifest (la revisión conserva el corte inmutable `source.commit`).
- Antes de cualquier operación en Frente 6, volver a comprobar HEAD, SHAs de los paths pendientes y el gate read-only. Un `REVIEW_REQUIRED` no es aptitud para merge.

### Entrega al Frente 6, aún pendiente

1. Integrar selectivamente `privateReadServices(deps)` en un **adaptador server-only** bajo sesión real, no por request JSON. No alterar la política `detroidEnabled` ni activar nuevos casos por defecto.
2. Aportar `allowSavedComparison`, `allowCausalAudit` y `allowExploration` como reglas confiables. Comparación, auditoría y exploración siguen siendo solo lecturas.
3. Ejecutar sobre **el nuevo SHA integrado** todas las pruebas de `tests/detroid-*.test.mjs`, `npm run typecheck`, `npm run build`, tests de aislamiento multiempresa/RLS y revisión de mensajes HTTP/no-store/campos sensibles. El resultado bruto del comparador jamás debe entregarse a clientes.
4. No tocar el PR #262 DRAFT ni producción sin certificación completa y autorización posterior.

**No ejecutado en este bloque:** suite completa del repositorio, compilación Next, CI, SQL en QA, pruebas de navegador o Android. **Detroid base 27% conservado, alcance ampliado N/D**. El bloque mejora la preparación del flujo, no convierte el 27% en integración funcional.


## Bloque 20 — reautorización de la ruta original de exploración (2026-10-27)

**Objetivo:** corregir un defecto de acceso real en `attemptService.explore`, la ruta antigua usada por el servicio existente de Detroid; no agregar nuevas API, nuevos resultados, motores duplicados ni código de Frente 6. Trabajo realizado solo en `feat/detroid-chat-01-motor` partiendo del HEAD de `detroid` `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 continúa DRAFT.

### Defecto identificado en código original

En `lib/detroid/attempt-service.ts`, el método `explore(actor,id,input)` llamaba a `load`, comprobaba `access.decide`, **esperaba la política asíncrona** `deps.allowExploration(actor,attempt)` y entregaba inmediatamente una exploración con el texto original de decisiones ya recorridas. Si esa política revocaba `access.read` o `access.decide`, desactivaba al actor, cambiaba la identidad o alteraba la revisión/historial, el método podía proyectar una respuesta sin revalidar. `allowExploration` devolviendo un valor truthy no booleano también podía autorizar indebidamente. La exposición de `reason` es inherente al DTO legado y hace relevante la revocación final.

### Corrección de código

**Archivo modificado:** `lib/detroid/attempt-service.ts` (anterior SHA `dfb69b45c796862bad9573f39b07b33186fb01db`, posterior `f7fb12c083ea09dcee56754a34daddfcd90348ad`).

- En el método original `explore` (sin alterar los demás métodos) se exige `actor.active===true`, se conserva `actor.id` y se exige `access.read===true` y `access.decide===true`.
- Se captura un valor inmutable de `comparisonSnapshot(attempt)` **antes** de esperar la primera política. La política se evalúa dos veces, y solo el booleano exacto `true` autoriza cada paso; la política ausente deniega.
- Tras la primera política, se **relee** `repository.read(id)`, se verifica mismo intento/propietario/organización, se valida permiso actual de lectura y decisión y se exige misma revisión y misma huella estructural, incluso si el adaptador devuelve referencias reutilizadas.
- Tras la política final, se repiten identidad/actividad, lectura y decisión, así como la revisión y huella. Solo después se usa el motor `explore(scenario,current.commands,input,true)`.
- **No cambia el contrato** de parámetros ni el DTO de respuesta del servicio existente. No añade escrituras. Mantiene explícita la limitación: tres revisiones de permisos y una huella no equivalen a una transacción de PostgreSQL/RLS que cubra una revocación posterior al último chequeo.
- No altera por este trabajo las decisiones de permisos corporativos ya existentes: se exige el `deps.access` confiable por cada solicitud; el control multiempresa final depende del adaptador real de sesión/RLS.

### Evidencia roja/verde, QA focalizada

Nuevo archivo **`tests/detroid-legacy-exploration-access.test.mjs`** con **13 pruebas** sobre el `attemptService` real reconstruido con SHA Git **idéntico al origen**, para: propietario autorizado y sin escrituras; política ausente; política no booleana en ambas consultas; revocación de lectura antes/después; pérdida de permiso `decide`; actor inactivo o truthy no booleano; cambio de identidad/actividad durante política; revisión obsoleta; mutación de historial sin revisión; borrado/cambio de propietario u organización; revocación durante acceso final; y 16 consultas concurrentes.

- El fixture de prueba **se corrigió antes de la entrega** para usar `FIRST_CHAPTER` con decisiones originales completas `request/promise → commitment/check → review/recover` y abrir una exploración desde `forkSequence=2`; con el motor real, el primer nodo recorrido contiene `decision.reason`. Esto evita falsos positivos con un escenario incompleto.
- **RED**: `node --experimental-strip-types --test tests/detroid-legacy-exploration-access.test.mjs` contra `attempt-service.ts` anterior exacto (Git blob `dfb69b...`): **2 PASS / 11 FAIL**, exit=1, `/mnt/data/detroid20/final_red.log`.
- **GREEN**: el mismo test contra `attempt-service.ts` corregido exacto (Git blob `f7fb12...`): **13 PASS / 0 FAIL**, exit=0, `/mnt/data/detroid20/final_green.log`.
- **PASS typecheck focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/attempt-service.ts` (exit=0).
- Las pruebas y la corrección fueron verificadas por hashes Git locales y con `GitHub fetch_file`:
  - `attempt-service.ts` = `f7fb12c083ea09dcee56754a34daddfcd90348ad`.
  - `detroid-legacy-exploration-access.test.mjs` = `98eb37b3d89665b2f9870ca1f80b086996935fc8`.
  - `comparison-snapshot.ts` sin cambios = `8b69ce91897357b293ec1f2bbef2f9e67969b358`.
- **Limitación de la QA:** el archivo **completo y exacto** de `attempt-service.ts` se ejecutó realmente, junto con `comparison-snapshot.ts` exacto. Sin embargo, `engine.ts`, `retrospective.ts`, `campaign.ts`, `attempt-list.ts`, `academic-feedback.ts`, `evidence-candidates.ts` y `academic-evidence.ts` se sustituyeron **solo en el arnés local** para aislar los chequeos de autorización; la última ejecución NO es una prueba integral del motor ni prueba que el test ya haya pasado contra el checkout completo. La fuente entregada en GitHub sí importa el `FIRST_CHAPTER` real. La salida original se mantiene compatible en forma, pero necesita revalidarse contra las pruebas originales del repositorio en Frente 6.
- Commits: `c0c3778d173f5b69398f707d6b70d273ca5e19b9` (corrección de servicio); `312595bb7c3da40f030072638f894a2bf4b7932f` (test inicial); `ea1b090ad3701d36a2dde236d64fca4b63e7e8c3` (fixture completo real).

### Entrega de integración: manifest actualizado

El manifiesto `docs/detroid/chat-workstreams/01-handoff-06.json` se refrescó, preservando el destino `feat/detroid-chat-06-integracion@c887e158fea1507315d1b719d70140f016e52a84`, y congelando nuevo origen `ea1b090ad3701d36a2dde236d64fca4b63e7e8c3`. Comparación de árboles recursivos GitHub sin truncamientos:

- **36 archivos** del Frente 1 frente a la base `detroid`: **20 idénticos en Frente 6**, **11 ausentes**, **5 divergentes** (incluye ahora `lib/detroid/attempt-service.ts` modificado).
- **93 comprobaciones de completitud y SHA PASS** contra los tres árboles GitHub con hashes reales. **Es una verificación de inventario, no 93 pruebas del motor.**
- Commit del manifiesto `0d54c901d92871771b62dae4d16612b131a3a699`; blob resultante `dbdd001c83bc3bc361f704e8f5c8c59a7c2cfff7`. El propio archivo de manifiesto posterior al corte está permitido solo como documentación y no autoriza copiar código nuevo automáticamente.
- Handoff específico: incorporar en Frente 6, con comparación de SHA antes de escribir, **la corrección de la ruta legacy de exploración y su test**; mantener la suite propia de Frente 6 y los demás 20 archivos idénticos. No reemplazar ciegamente `tests/detroid-integration-contracts.test.mjs`.
- **NOT RUN**: tests originales `detroid-attempt-service.test.mjs` ejecutados sobre el checkout real tras el parche, `npm test` global, typecheck de Next.js completo, build, CI, Auth/JWT real, SQL/RLS/multitenant en QA, web y Android. No afirmar QA integral ni preparación para despliegue.

**Resultado:** defecto real de autorización de la ruta de exploración existente corregido, con evidencia roja/verde y entrega selectiva registrada. La rama 06, PR #262 y producción permanecen intactos. Avance histórico base de Detroid **27% conservado**, alcance ampliado N/D.


## Bloque 21 — revalidación del acceso después de cargar escenarios (2026-10-27)

**Alcance:** `feat/detroid-chat-01-motor`, branch-head inicial del bloque `e93d543aeed9e07202d6db00e954820757df47aa`. Base de PR #262 DRAFT `detroid@fd8be3ca651be71040e143ce688a525cc404cf45`. Ninguna edición en `main`, rama `detroid`, Frente 6, Supabase remoto, Stripe, rutas públicas o producción.

### Defecto reproduccible en servicio existente

`attemptService.load` comprobaba `deps.access(...).read` **antes** de esperar la carga asíncrona `deps.scenario`, pero no después. Si durante esta espera expiraba membresía, se revocaba acceso, cambiaba identidad/actividad o se mutaba una referencia almacenada, las rutas basadas en `load` (`resume`, `history`, `journey` y otros usos) podían devolver datos con permisos obsoletos. Paralelamente, `attemptService.start` autorizaba la creación **antes** de cargar/validar escenario, pero no reconfirmaba permisos `read`, `decide`, `configure` justo antes del INSERT. Tanto `active` como `read` en servicio base utilizaban truthiness en vez de booleanos estrictos.

### Cambios mínimos en código

- `lib/detroid/attempt-service.ts` cambia de blob `f7fb12c083ea09dcee56754a34daddfcd90348ad` (bloque 20) a **`6e67c6fe8d490a53c89a5d20decc81d08764c5de`** (bloque 21). El método de exploración protegido del bloque 20 permanece intacto.
- `active(actor)` exige ahora `actor.id` como string no vacío y `actor.active===true`; rechaza valores truthy como `'yes'`.
- `load`: captura identidad del actor, exige primera lectura `access.read===true`, conserva una huella estructural de intento vía `comparisonSnapshot`, espera el escenario, vuelve a validar identidad/actividad, exige nueva lectura en vivo `access.read===true`, vuelve a validar identidad y confirma que la huella no cambió. Devuelve el objeto de acceso **revalidado**, también utilizado para autorización posterior de `submit`, `rename` y otras rutas.
- `start`: exige `read/decide/configure===true` estrictos, fija el dueño del nuevo intento, vuelve a validar actor e identidad y ejecuta una **segunda comprobación de acceso después de `scenario` + `validateScenario` y antes del INSERT**. Sin nuevas dependencias ni nuevas llamadas de escritura.
- La huella solo detecta mutación in-place de referencias reusadas. Sin una segunda lectura de registro ni transacción SQL, no prueba que una copia ya cargada sea la versión más reciente: **aún se necesita el control CAS/RLS del adaptador**. La autorización también puede revocarse después del último `access`, por lo que no se afirma aislamiento transaccional.

### Evidencia roja/verde

- Nuevo `tests/detroid-attempt-lifecycle-access.test.mjs`, 12 casos: uso normal y sin escrituras, revocación durante `scenario` en `resume`, `history` y `journey`, cambio de identidad/actividad, actor no booleano, modificación in-place de propietario/historial/revisión, revocación durante segundo `access`, y denegación de `start` ante revocación de lectura, decisión, configuración o actividad con prueba de que **no hay INSERT**. El test importa `FIRST_CHAPTER` del repositorio.
- **RED**: `node --experimental-strip-types --test tests/detroid-attempt-lifecycle-access.test.mjs` con servicio anterior de hash exacto `f7fb12...`: **0 PASS / 12 FAIL**. Archivo `/mnt/data/detroid21/red-final.log`.
- **GREEN**: mismo test con servicio nuevo de hash exacto `6e67c6...`: **12 PASS / 0 FAIL**. Archivo `/mnt/data/detroid21/green-final.log`.
- **PASS typecheck focalizado**: `tsc --noEmit --module nodenext --moduleResolution nodenext --target es2022 --allowImportingTsExtensions --skipLibCheck lib/detroid/attempt-service.ts`, Node v22.16.0 y TypeScript 5.8.3.
- **Limitación del arnés**, no ocultar: servicio y `comparisonSnapshot` son blobs reales cotejados con GitHub; las dependencias `engine`, `campaign`, `retrospective`, `academic-evidence` y otros auxiliares se sustituían localmente en esta regresión, aunque la nueva prueba **importa** el módulo `FIRST_CHAPTER` normal en GitHub. No se ha ejecutado dicha prueba en checkout completo con el escenario real ni se han reejecutado `tests/detroid-attempt-service.test.mjs`/suite Detroid original en este bloque. Se validó la semántica de la autorización del servicio mediante callbacks, **no** el replay completo del motor.
- Código fuente publicado y cotejado exactamente contra el archivo ejecutado, blob `6e67c6fe8d490a53c89a5d20decc81d08764c5de`. Archivo de pruebas publicado, blob `7a5373bb10b40c8072ca64210eb89bf8a79c2436`; su contenido fue revisado, con formato ligeramente distinto del test local equivalente ejecutado, por lo que **no se atribuye al blob del test una ejecución de hash idéntico**.
- Commits: `68385488f71167a15545a7ce35a99581167c7ff0` (corrección del servicio), `5df292f458190032d222ce63d5a634875da444d9` (nuevo test).

### Handoff a Frente 6

Se renovó el manifiesto `docs/detroid/chat-workstreams/01-handoff-06.json`, fijando la fuente `5df292f458190032d222ce63d5a634875da444d9` y manteniendo el destino `c887e158fea1507315d1b719d70140f016e52a84`. Inventario del Frente 1 versus rama base: **37 paths**, **20 ya idénticos** en Frente 6, **12 ausentes** y **5 divergentes**. Los ausentes incluyen documentos y scripts opcionales; no son 12 módulos de producto.

- El nuevo `attempt-service.ts` sustituye al blob y la instrucción de los bloques 20/21: incorporar **las dos correcciones** y la prueba respectiva, sin aplicar `update_file` directamente sobre Frente 6 desde este workstream.
- El responsable del Frente 6 debe ejecutar `tests/detroid-attempt-service.test.mjs`, `tests/detroid-legacy-exploration-access.test.mjs`, `tests/detroid-attempt-lifecycle-access.test.mjs` y las demás regresiones con dependencias reales, junto a `npm run typecheck`, `npm run build`, sesión real y revocación de membresía/RLS en PostgreSQL de QA. Si una prueba falla, reparar la incompatibilidad **antes** de incorporar a PR #262.
- `compareAndSwap` e `insert` necesitan controles de acceso a nivel DB atómicos; los rechecks de JS reducen carreras pero **no** son garantías de seguridad transaccional.
- **NOT RUN:** CI de este SHA, suite completa, build de Next.js, esquema remoto Supabase/RLS, navegación web/Android, certificación. **No desplegar**.

**Resultado:** corrección puntual con regresión roja/verde del servicio original; integración pendiente. Porcentaje histórico base Detroid **27% conservado**, alcance ampliado N/D.
## Bloque 22 — primera regresión en checkout completo y escenario corrupto fail-closed (2026-10-27)

**Alcance:** solo `feat/detroid-chat-01-motor`. PR #262 sigue DRAFT. Sin tocar `detroid`, `main`, Frente 6, Supabase remoto, Stripe ni producción.

### Hallazgo

Por primera vez se ejecutó la suite contra un **clon completo de la rama con `npm ci`**, no contra copias parciales con stubs. Resultado inicial: **312/316 Detroid**. Las 4 fallas estaban en `tests/detroid-private-boundary-matrix.test.mjs` (commit `07c839b`): su fixture devolvía como escenario un objeto `{id,version}` sin nodos ni métricas. Con los **dobles** de bloques previos pasaba; con `causal-audit.ts` real reventaba con `TypeError: Cannot convert undefined or null to object`. Esto revela además un **defecto real del motor**: un registro de escenarios corrupto filtraba un `TypeError` sin contrato en vez de fallar cerrado.

### Cambio

- `saved-comparison-service.ts`, `causal-audit-service.ts`, `exploration-presentation-service.ts`: tras la comprobación de identidad/versión, `trustedScenario()` ejecuta el `validateScenario` existente del motor y convierte cualquier escenario inválido en `SCENARIO_UNAVAILABLE`. No se duplica validación: se reutiliza la del motor. Sin cambios de contrato de éxito.
- Fixture de la matriz: usa `FIRST_CHAPTER` real e intento terminado `promise → check → recover`.
- Dos pruebas nuevas: seis escenarios corruptos (sin métricas, sin nodos, `start` inexistente, métrica infinita, aristas rotas, stub) fallan cerrado en los tres servicios sin escrituras; lecturas repetidas producen proyecciones idénticas.

Commits: `2aa0217` (fix), `f9bf43d` (tests).

### Evidencia (checkout completo, Node 22.23.4)

| Verificación | Estado |
| --- | --- |
| `node --experimental-strip-types --test tests/detroid-*.test.mjs` | **PASS 318/318** antes del rebase; **343/343** después |
| `npx tsc --noEmit` (typecheck integral del repo) | **PASS** (exit 0) |
| `npm test` global | **2080/2084** tras rebase (2055/2059 antes) — 4 FAIL **preexistentes y ajenos a Detroid** (isotipo de marca, menú compacto, traducciones, CTA Android). Antes del cambio: 8 FAIL (estos 4 + los 4 de la matriz) |
| `npx next build` (tras generar `scripts/localization-sections.mjs`) | **PASS**, 225 páginas |
| `npm run build` con `prebuild` completo | **BLOCKED** por los 4 tests ajenos incluidos en `prebuild` |
| PostgreSQL/RLS, HTTP con sesión, CI remoto, navegador, Android | **NOT RUN** |

### Notas para Frente 6

- Las cifras PASS de bloques 1–19 eran de arneses parciales; **este bloque es la primera evidencia sobre fuentes reales**. Los 4 FAIL globales restantes pertenecen a otros frentes; no se tocaron.
- El manifiesto `01-handoff-06.json` (corte `4764b09`) **queda desactualizado**: tres servicios entregables cambiaron. El gate del bloque 18 lo bloqueará correctamente (`SOURCE_UNREVIEWED_CHANGE`) hasta refrescarlo.

**Avance base Detroid 27% conservado; alcance ampliado N/D.**

**Adenda tras rebase sobre `93ac3d5`:** la rama remota avanzó en paralelo (bloque 20 de exploración legada y re-verificación de acceso tras `await` del escenario, `6838548`). Ese HEAD remoto **ya estaba en rojo**: `6838548` añade un `access()` extra que contradice el conteo `accesses:3` fijado en `312595b`. Se ajustó la expectativa a `accesses:4` (el control adicional es intencional y más estricto; no se tocó código). Tras rebase: **Detroid 343/343 PASS**, `tsc --noEmit` PASS. Este bloque se renumera como 22 (los bloques 20 y 21 los publicó en paralelo otra sesión).


## Bloque 23 — manifiesto de entrega generado desde Git (2026-10-27)

**Alcance:** solo `feat/detroid-chat-01-motor`. Frente 6 (`c887e158`), `detroid` (`fd8be3ca`) y PR #262 DRAFT sin tocar.

### Problema

Tras el bloque 22 el gate del bloque 18 bloqueaba correctamente (`SOURCE_UNREVIEWED_CHANGE` en los tres servicios privados). Los manifiestos anteriores se refrescaban a mano, lo que ya había producido desfases de conteo y riesgo de perder notas de revisión.

### Código

- **Nuevo `scripts/detroid-front1-handoff-manifest.mjs`**: `buildHandoffManifest()` (pura) y `generateFromGit()` (solo lectura: `rev-parse`, `merge-base`, `diff --name-only`, `ls-tree`; sin fetch, checkout ni escritura de refs). Clasifica `base..source` contra el árbol destino en unchanged/missing/different, ordena por ruta, valida el resultado con `validateHandoffManifest` del gate existente y siempre emite `REVIEW_REQUIRED`, `readyToMerge:false`.
- Conserva acción y razón revisadas del manifiesto anterior; si el blob fuente cambió, lo lista en `proof.rereview` y antepone una marca de re-revisión **sin apilar** notas. Si cambia la categoría (ausente → divergente) descarta la acción vieja. Rechaza borrados, duplicados, SHA inválidos, rutas inseguras y fuentes fuera de la base.
- `scripts/detroid-front1-handoff-check.mjs`: el generador y su test se añaden a la lista de herramientas no entregables. Sin otro cambio de criterio.
- **Nuevo `tests/detroid-front1-handoff-manifest.test.mjs`**: 7 pruebas (determinismo, herencia y re-revisión, cambio de categoría, entradas inválidas, repos Git temporales reales, fuente fuera de base, manifiesto versionado válido).

### Manifiesto regenerado

- Fuente congelada `443ed01b67f2add3fcbbe2c4c05bf4354528f2c4`, destino `c887e158fea1507315d1b719d70140f016e52a84`, base `fd8be3ca651be71040e143ce688a525cc404cf45`.
- **39 archivos: 20 idénticos, 14 ausentes, 5 divergentes.** `proof.rereview`: los tres servicios privados, `detroid-private-boundary-matrix`, `detroid-legacy-exploration-access` y este diario.
- Gate: **REVIEW_REQUIRED sin issues** (solo la nota esperada `SOURCE_HEAD_MOVED_REVALIDATE_FULL_DIFF`).

### Evidencia (checkout completo)

| Verificación | Estado |
| --- | --- |
| Generador + gate (`node --test`) | **PASS 23/23** (un primer FAIL real de la regex anti-apilado se corrigió antes del commit) |
| Detroid completo | **PASS 350/350** |
| `tsc --noEmit` | **PASS** |
| `npm test` global | **2087/2091**; los mismos 4 FAIL preexistentes ajenos a Detroid |
| PostgreSQL/RLS, HTTP, CI, navegador, Android | **NOT RUN** |

**Uso para Frente 6:** `node scripts/detroid-front1-handoff-manifest.mjs` (stdout) o `--write`; después `node scripts/detroid-front1-handoff-check.mjs`. Regenerar ante cualquier movimiento de fuente o destino. `REVIEW_REQUIRED` nunca equivale a aprobación.

**Avance base Detroid 27% conservado; alcance ampliado N/D.**


## Bloque 24 — revisión y cierre del trabajo paralelo de bloques 20–21 (2026-10-27)

**Alcance:** solo `feat/detroid-chat-01-motor`. Revisión del código publicado en paralelo por otra sesión (`c0c3778`…`2b22b91`). A partir de aquí esta rama tiene un solo escritor.

### Revisión de `attempt-service.ts` (bloques 20–21)

| Cambio de la otra sesión | Veredicto |
| --- | --- |
| `active()` estricto (`id` string, `active===true`) | Correcto; se conserva |
| Re-verificación de acceso y huella tras el `await` del escenario en `load()` y antes del INSERT en `start()` | Correcto; se conserva |
| `explore` legado: dos políticas, relectura, revisión y huella; política ausente → `EXPLORATION_FORBIDDEN` | Correcto y **sin cambio de contrato**: `retrospective.explore` ya lanzaba `EXPLORATION_FORBIDDEN` con `allowed=false`, y `http.ts` ya lo mapea a 403 |
| `load()` no validaba la estructura del escenario recibido del registro | **Defecto.** Un escenario corrupto filtraba errores crudos del motor en `resume`, `history`, `journey`, `submit`, etc. Corregido aquí |
| Bloque 21 rompió el test del bloque 20 (`accesses:3` vs. 4 reales) | **Defecto de QA**: el bloque 21 reportó solo su propio test 12/12 y no re-ejecutó el del bloque 20; la rama quedó publicada con 1 FAIL. Corregido en `d48d840` (bloque 22) |
| Manifiesto editado a mano en `93ac3d5` | Reemplazado por el generador del bloque 23 |

### Corrección

- `load()` aplica el `validateScenario` existente tras la identidad/versión y responde `SCENARIO_UNAVAILABLE` ante cualquier escenario inválido. `start()` se deja igual: ya responde un error de contrato (`INVALID_SCENARIO`) y cambiarlo alteraría su contrato.
- Prueba roja→verde en `tests/detroid-attempt-lifecycle-access.test.mjs`: cinco escenarios corruptos × cuatro operaciones (`resume`, `history`, `journey`, `submit`) fallan cerrado sin escrituras. **RED** 12/13 antes del fix, **GREEN** 13/13 después.
- Manifiesto regenerado con el generador: fuente `3d167a19b3637889aa33d072a6ddb7a25a532ae9`, 39 archivos (20/14/5), `rereview` = `attempt-service.ts`, su test y este diario. Gate **REVIEW_REQUIRED sin issues**.

### Evidencia (checkout completo)

| Verificación | Estado |
| --- | --- |
| Detroid completo | **PASS 351/351** |
| `tsc --noEmit` | **PASS** |
| `npm test` global | **2088/2092**; los 4 FAIL preexistentes ajenos a Detroid |
| `npx next build` | **PASS** |
| PostgreSQL/RLS, HTTP con sesión, CI, navegador, Android | **NOT RUN** |

**Estado del frente:** motor, comparación, causalidad, exploración y fachada privada validados contra fuentes reales. Pendiente fuera de este frente: aplicación selectiva en la rama 06, adaptador transaccional con RLS, y QA web/Android. **Avance base Detroid 27% conservado; alcance ampliado N/D.**


## Bloque 25 — rendimiento en escenarios extensos (2026-10-27)

**Alcance:** solo `feat/detroid-chat-01-motor`. Último requisito abierto propio del frente (punto 11 del encargo).

### Medición inicial (escenario sintético lineal, 2 opciones por nodo, 4 métricas)

| Operación | n=256 | n=1024 | n=1024, diferidos acumulados | n=4999 (máx.) |
| --- | --- | --- | --- | --- |
| `replay` | 13 ms | 16 ms | 47 ms | 269–807 ms |
| `analyzeObservedConsequences` | 10 ms | 17 ms | 59 ms | — (límite 1024) |
| `auditObservedCausality` | 17 ms | 46 ms | 82 ms | — |
| `compareSavedAttempts` | 17 ms | 75 ms | 96 ms | — |
| **`explore`, ruta completa** | **261 ms** | **6 450 ms** | **10 290 ms** | — |

**Hallazgo:** `explore` era cuadrático. Llamaba `decide()` por cada comando y cada `decide()` revalidaba el escenario y reproducía el prefijo entero. En servidor era un vector de denegación de servicio: una sola petición de exploración larga ocupaba el proceso varios segundos.

### Corrección (sin duplicar el motor)

- `engine.ts`: nuevo `advance(s, state, command)` exportado, que es el mismo `apply` interno que usa `decide`, aplicado a un estado ya producido por `replay`/`advance`. Rechaza estados de otro escenario o versión (`STATE_SCENARIO_MISMATCH`) y conserva el tope `TOO_MANY_COMMANDS`. No cambia `replay`, `decide` ni sus contratos.
- `retrospective.ts`: el bucle de `explore` usa `advance` sobre el estado acumulado. Siguen iguales la validación de la bifurcación, reutilización de `requestId`, `STALE_DECISION`, `INVALID_TRANSITION`, idempotencia y la forma `{journey, comparison}`.
- **Resultado:** `explore` a n=1024 pasa de 6.4–10.3 s a **65–103 ms** (≈100×). Las demás operaciones ya eran lineales y no se tocaron.

### Pruebas (`tests/detroid-motor-scale.test.mjs`, 6)

1. Equivalencia exacta de `{journey, comparison}` contra la implementación anterior de replay completo en cuatro bifurcaciones de `FIRST_CHAPTER`.
2. Equivalencia en rutas sintéticas de 120 nodos, con diferidos cercanos y acumulados, bifurcando en 1, 37 y 120 y con rutas parciales y completas.
3. Reglas conservadas: decisión obsoleta, `requestId` reutilizado (original y duplicado), transición inválida, comando de más.
4. Presupuestos de tiempo a 1024 comandos para las cinco operaciones, unas 10× por encima de lo medido para detectar regresiones cuadráticas sin ser frágiles en CI.
5. Escenario máximo de 5000 nodos sin desbordar la pila.
6. `advance` idéntico paso a paso a `decide`, retry idempotente y rechazo de estados ajenos.

**RED** antes del fix: 4/5 (explore 6.6–6.7 s contra un presupuesto de 2 s). **GREEN** después: 6/6.

Commits: `ef84406` (pruebas), `38cbdb0` (fix), `f39fb78` (manifiesto).

### Evidencia (checkout completo)

| Verificación | Estado |
| --- | --- |
| Detroid completo | **PASS 357/357** |
| `tsc --noEmit` | **PASS** |
| `npm test` global | **2094/2098**; los 4 FAIL preexistentes ajenos |
| `npx next build` | **PASS** |
| Manifiesto regenerado (fuente `38cbdb05`) | 41 archivos: 19/15/7. `engine.ts` y `retrospective.ts` ahora divergen del Frente 6 y quedan como `RECONCILE_AFTER_REVIEW`. Gate **REVIEW_REQUIRED sin issues** |
| Carga concurrente real en servidor, base de datos, CI, web y Android | **NOT RUN** |

### Límites conocidos

- `replay` a 5000 nodos con diferidos acumulados tarda unos 0.8 s: `pending` se copia y filtra en cada paso. Es aceptable dentro del tope de escenario. Indexar `pending` cambiaría la forma pública de `State`, así que no se hizo.
- Los tiempos son de este contenedor. La validación definitiva de latencia requiere el adaptador real con Supabase.

**Con este bloque los 12 puntos del encargo tienen implementación y pruebas en la rama.** Lo pendiente queda fuera del frente: aplicación selectiva en la rama 06, adaptador transaccional con RLS y QA web/Android. **Avance base Detroid 27% conservado; alcance ampliado N/D.**
