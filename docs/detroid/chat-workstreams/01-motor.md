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
