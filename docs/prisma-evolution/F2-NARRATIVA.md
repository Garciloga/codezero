# Prisma Evolution · Frente 2 — Arquitectura narrativa y temporadas

Issue maestro: #321 · Código: `lib/prisma-evolution/narrative/` · Pruebas: `tests/prisma-evolution-f2-narrative.test.mjs`

## 1. Inventario del contenido existente (conservado sin cambios)

| Elemento | Ubicación | Estado |
|---|---|---|
| 8 etapas × 3 capítulos (24) | `lib/detroid/campaign.ts` (`DETROID_STAGES`) | sin cambios |
| Capítulo 1 `account-in-risk` v1 | `lib/detroid/campaign.ts` | sin cambios, `active_sandbox` |
| Capítulos 2–24 (ids `detroid-chNN-*`, v1) | `lib/detroid/scenarios/chapter-NN.ts` + `editorial-chapters/` | sin cambios |
| Permisos / entitlement | `lib/detroid/entitled-attempts.ts`, `personal-entitlement.ts` | sin cambios |
| Motor causal (Frente 1) | `lib/detroid/engine.ts`, `causal-*.ts` | **no modificado**; sólo se consume su API pública |

La prueba `legacy Detroid inventory` verifica que los 24 capítulos y 8 etapas siguen intactos. El catálogo mensual reutiliza capítulos heredados como experiencias semanales opcionales.

## 2. Contrato con el Frente 1

`docs/prisma-evolution/CONTRACTS.md` aún no existe en `main`; este frente se apoya únicamente en los tipos públicos `Scenario`, `Command`, `State` y en `validateScenario`/`replay` de `lib/detroid/engine.ts`.

- Un capítulo de temporada (`AuthoredChapter`) se **compila** por participante (`compileChapter`) a un `Scenario` normal del motor. Nodos condicionales, variantes por puesto, decisiones exclusivas y métricas iniciales se resuelven antes de llegar al motor.
- El id compilado es `<chapterKey>-<hash>` y la versión es `contentVersion`. Guardar (`scenarioId`, `version`, `commands`) basta para reproducir el intento; `replaySeason` recompila y rechaza `VARIANT_MISMATCH`.
- El estado persistente (`WorldState`: banderas, relaciones con personajes, estado de organizaciones, ganchos futuros, lecciones) se deriva con `foldWorld` desde el `State` reproducido, nunca desde datos del cliente.
- El motor exige DAG: la recuperación es otro nodo, no un bucle.

## 3. Temporada 1 «Lumen en tensión» (implementada y probada)

Organizaciones ficticias: Nexo Servicios (empleadora) y Lumen Logística (cliente). Personajes: Marina Ortega, Héctor Salas, Raúl Méndez, Inés Calderón, Tomás Vidal.

| Capítulo | Conflicto | Información incompleta | Variantes |
|---|---|---|---|
| C1 La renovación de Lumen | promesa comercial no estimada + sobrecargo de facturación | viabilidad, si el cliente lo detectó, capacidad real | admin: `fix-process`; TL/admin: `rebalance-team`; ruta de recuperación desbloqueada si el riesgo sube |
| C2 Capacidad rota | pico de carga + incidente de 300 envíos | causa raíz | entrada distinta por puesto (`queue` / `staffing` / `budget-call`); eventos `deadline-collision` y `audit-question` sólo si C1 los sembró |
| C3 Revisión trimestral | renovación/expansión + riesgo de renuncia | — | `ceo-escalation` si la relación con Marina es baja; `resignation-signal` si hubo sobrecarga; opciones exclusivas (`propose-expansion`, `retire-discount`, `preempt-disclosure`) según historial |

Cifras verificadas por enumeración exhaustiva (rol `practiced`):

| Rol | Rutas de temporada | Variantes compiladas C1/C2/C3 | Mundos finales distintos |
|---|---|---|---|
| Empleado | 2 448 | 1 / 10 / 36 | 248 |
| Team Leader | 7 332 | 1 / 10 / 44 | 558 |
| Administrador | 6 930 | 1 / 10 / 36 | 528 |

Errores con recuperación: el crédito silencioso puede revelarse en C2 (`tell-truth`) o corregirse en C3 (`preempt-disclosure`); la promesa no validada se recupera en C1 (`own-it`) o C2 (`renegotiate-openly`). Cada error deja una lección que alimenta la reflexión.

Ganchos sembrados para meses futuros (planificados, no jugables aún): `m2-discount-precedent`, `m2-support-attrition`, `m2-account-rescue`, `m3-integration-delivery`, `m3-lumen-expansion`, `m4-billing-audit`, `m4-cover-story`.

## 3b. Temporada 2 «Precedentes» (mes 2, implementada y probada)

Consume los ganchos del mes 1 y los marca como resueltos (`resolveHooks`); quien no los sembró vive otro mes con el mismo elenco (nuevo: Paula Ríos / Orión Retail, competidor Vela Systems).

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 El precio de un precedente | `discount-ask` si hubo descuento en el mes 1 (si no, `scope-ask`); `attrition` (renuncia de Inés) si hubo sobrecarga | admin `set-policy`; TL/admin `counteroffer` |
| C2 Licitación | `tender` contra Vela si Lumen quedó en riesgo (si no, `health-check`); `transparency-record` sólo si se reveló el error de facturación | — |
| C3 Causa raíz | `tomas-pressure` si en el mes 1 se usó la versión «ajuste comercial» | TL/admin `escalate-ethics`; empleado `own-pilot` |

Historias distintas acumuladas al cierre del mes 2 (mundos únicos): empleado 61 536 · Team Leader 152 896 · administrador 115 776. Siembra para meses 3–4: `m3-orion-margin`, `m3-knowledge-gap`, `m4-audit-pressure`.

Cambio de contrato compatible: condiciones `hook` y consecuencias `resolveHooks`. Las huellas de la temporada 1 no cambiaron.

## 3c. Temporada 3 «Entregar lo prometido» (mes 3, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 La fecha llega | `due` sólo si en el mes 1 se comprometió la integración completa (si no, `roadmap-ask`: el costo de haber dicho que no); `use-estimation` si en el mes 2 se creó el paso de estimación; `config-break` si Inés se fue sin documentar | — |
| C2 Crecer o consolidar | `expansion-offer` si Lumen pidió ampliar; `win-back` si Lumen se perdió en el mes 2 (cuenta recuperable); `reprice-orion`/`reduce-cost` si el margen de Orión quedó en riesgo | admin `portfolio-policy` |
| C3 El trimestre en el espejo | autoevaluación; el foco elegido queda como bandera para el mes 4+ | entrada distinta: empleado `feedback`, TL `team-review`, admin `leadership-review` |

Al terminar el mes 3 ya no queda pendiente ningún evento de los meses 1 a 3; los siguientes apuntan a los meses 4, 5, 6 y 10.
Desde el mes 3 la prueba de continuidad usa una muestra determinista de hasta 6 000 historias por capítulo, porque la enumeración completa crece de forma combinatoria. Las cifras de esa muestra son un **mínimo**: más de 59 000 historias distintas por puesto al cierre del mes 3.

## 3c-bis. Temporada 4 «Auditoría» (mes 4, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Llega la auditoría | `credit-review` si hubo crédito silencioso (y `show-disclosure` si luego se reveló); `inconsistency` si sobrevivió la versión «ajuste comercial»; si nunca se ocultó nada, `clean-sample` audita descuentos sin aprobación | admin `self-report`; TL `protect-team-truth` |
| C2 Hallazgos | `consequence` sólo con hallazgo grave | admin `fair-sanction`; TL `support-member`; TL/admin `own-control` |
| C3 Reconstruir confianza | `mentor-others` si en el mes 3 se eligió el foco de integridad | — |

Prueba clave: la auditoría alcanza **exactamente** a las historias que eligieron el crédito silencioso en el mes 1, y corregir tarde (meses 1 a 3) produce siempre un hallazgo menor. Siembra: `m9-reputation-leak`, `m11-control-fatigue`.

## 3c-ter. Temporada 5 «Calidad bajo escala» (mes 5, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Los errores pequeños | `debt-surfaces` **exactamente** si en el mes 3 hubo atajo (`crunch`, `patch-and-go`, `take-all`); `scale-break` si Lumen se expandió; si no, `stable-ops` | TL/admin `debt-budget` |
| C2 Automatizar o revisar | herramienta de Vela Systems (el competidor de la licitación), con fallo silencioso | admin empieza en `investment-case` |
| C3 El estándar del equipo | arranque afectado por `retro_habit` / `overtime_normalized` | TL/admin `peer-champions`; empleado `teach-by-example` |

Siembra: `m6-automation-vendor`, `m9-silent-errors`.

**Corrección editorial `pe-s04-c2` v1 → v2:** declarar con honestidad o aplicar una medida proporcional ahora también cierra la versión falsa (`cover_story`). La detectó la prueba de continuidad. v1 nunca se publicó, así que no hay intentos que migrar. Cuando haya contenido publicado, las versiones anteriores tendrán que conservarse para reproducir intentos antiguos; ese registro de versiones históricas **aún no existe**.

Muestreo de pruebas: la selección de la muestra pasó de «uno de cada N» a un hash de la historia, porque lo primero se alineaba con el orden de las opciones y descartaba ramas completas.

## 3c-quater. Temporada 6 «Dependencias cruzadas» (mes 6, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Fuera de tu control | `vendor-down` **exactamente** si en el mes 3 se estimó la integración con Vela o en el mes 5 se adoptó su herramienta; si no, `internal-cause` | admin `exit-clause` |
| C2 Negociar entre áreas | arranque afectado por `estimation_gate` / `blame_culture` | empleado `conflict` (favor a Comercial); TL/admin `sla-table` |
| C3 Comunicar acuerdos | cierre de semestre | — |

Siembra: `m9-partner-blame`, `m10-vendor-contract`.

## 3c-quinquies. Temporada 7 «Revisión semestral» (mes 7, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 La conversación de desempeño | `blame-mirror` **exactamente** si la historia arrastra `blame_culture`; si no, `recognition` cuando hubo transparencia proactiva, autodenuncia o confianza reconstruida | — |
| C2 Dar retroalimentación | — | empleado `peer`; TL `direct-report`; admin `leader-review` |
| C3 Plan del segundo semestre | `close-gap` sólo si hubo una brecha concreta (patrón de culpa asumido, calidad frágil, hallazgo moderado) | — |

`semesterReview()` compara los meses 1–3 con los 4–6 a partir de los intentos reproducidos: dimensiones consideradas, decisiones, recuperaciones, consecuencias diferidas, lecciones, confianza promedio y proporción de decisiones guiadas. Describe el caso, no califica a la persona. El servicio y la pantalla la muestran una sola vez, al cerrar el mes 6.

Siembra: `m8-rotation-offer` (si se elige explorar otro puesto), `m12-stretch-goal`.

## 3c-sexies. Temporada 8 «Explorar otro puesto» (mes 8, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Intereses y evidencia | `rotation-offer` **exactamente** si en el mes 7 se eligió explorar otro puesto; si no, `shadow` | — |
| C2 Caso puente | se vive el dilema del puesto contiguo | empleado cubre al líder (`as-leader`); TL cubre a Dirección (`as-admin`); admin pasa un día en soporte y sufre su propio control (`as-frontline`) |
| C3 Revisar la exploración | decisión de ruta (quedarse, preparar transición, seguir explorando); **no cambia el puesto real** | — |

**Modo exploración** (`exploreChapter`, `service.explore`, acción `explore` de la API): rejuega un capítulo ya terminado con **el mismo mundo acumulado** y otra perspectiva. Devuelve las opciones que sólo ese puesto veía, la ruta original frente a la explorada y la diferencia de métricas. Es de solo lectura: no guarda, no cambia la revisión, no resuelve ganchos; rechaza el propio puesto y capítulos sin terminar.

Corrección de pruebas: el muestreo por hash usaba FNV-1a sin mezcla final y su bit bajo es la paridad de la entrada, así que «una de cada 2» descartó todas las historias en un capítulo. Ahora termina con `fmix32`.

## 3c-septies. Temporada 9 «Crisis reputacional» (mes 9, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Se hace público | una sola crisis, la más grave pendiente, en este orden: `audit-leak` (hallazgo grave del mes 4 filtrado) → `error-pile` (errores silenciosos de los meses 3 y 5) → `vendor-strikes-back` (se culpó en público a Vela en el mes 6). Sin ganchos: `external-cause`, una crisis que no es culpa de Nexo pero hay que gestionar bien | admin `speak-yourself` |
| C2 Contención | `reputation_damaged` y `fear_climate` empeoran el arranque | empleado `frontline`; TL/admin `compensation` |
| C3 Cambiar el proceso | aviso temprano o protocolo de comunicación | admin `big-reform` |

Decisión de diseño: si hay varios ganchos de crisis, sólo se vive el primero y los demás se dan por absorbidos en esa misma crisis (`resolveHooks` de los tres). Así se evitan tres crisis seguidas en un mismo capítulo.
Siembra: `m10-crisis-cost`, `m11-post-crisis-change`.

## 3c-octies. Temporada 10 «Presupuesto del año siguiente» (mes 10, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Lo que ya está comprometido | facturas encadenadas, cada una **exactamente** si su gancho existe: `crisis-bill` (compensaciones del mes 9), `expansion-bill` (expansión de Lumen del mes 3), `vendor-bill` (contrato con Vela del mes 6). El margen erosionado, el margen mínimo o la pérdida de Lumen cambian el presupuesto inicial | — |
| C2 Defender una iniciativa | arranque mejorado si se guardó una reserva | empleado/TL `case`; admin `allocate` (seis propuestas, fondos para dos) |
| C3 Comunicar el presupuesto | `team_stretched` empeora el arranque | — |

Siembra: `m12-unfunded-commitment` si sólo se listó lo firmado.

## 3c-nonies. Temporada 11 «Liderar el cambio» (mes 11, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 La resistencia | `control-bypass` si en el mes 4 se eligió el control pesado; `reform-pushback` si tras la crisis se cazó al filtrador o se impuso una reforma amplia; **sólo** sin ninguno de los dos, `new-change` (un cambio ajeno que hay que implantar) | — |
| C2 Influir sin autoridad | `bridge_insight` del mes 8 mejora el arranque | empleado/TL `ally` (convencer a Raúl); admin `sponsor` |
| C3 Que sobreviva sin ti | responsable + métrica, o documentación | — |

Siembra: `m12-change-legacy`.

## 3c-decies. Temporada 12 «Trayectoria integrada» (mes 12, implementada y probada)

| Capítulo | Se activa por historial | Variantes de puesto |
|---|---|---|
| C1 Proyecto integrador | servicio conjunto Lumen–Orión. `marina-ally` si la relación con Marina llegó a 4+ (te pide liderarlo); `marina-doubt` si quedó por debajo de 1 (pide a otra persona); `unfunded` si en el mes 10 sólo se listó lo firmado | — |
| C2 Caso nuevo | cliente desconocido pide fecha en 24 h, **el mismo dilema del mes 1**; `use-other-lens` si se exploró otro puesto en el mes 8; `it-works` si el cambio del mes 11 quedó institucionalizado | — |
| C3 Plan de desarrollo | revisión del objetivo fijado en el mes 7 | — |

Al terminar el año: **ninguna historia conserva eventos pendientes** y todos los eventos sembrados durante el año los usa algún mes del catálogo (ambas cosas probadas).

`yearReview()` compara el mes 1 con el mes 12: la respuesta al mismo dilema (prometer una fecha sin estimar frente a preguntar antes), las dimensiones consideradas y las lecciones. El servicio y la pantalla la muestran al terminar el año.

## 3g. Pantalla de exploración, navegación y aprobación editorial

- **Exploración en pantalla** (`app/components/prisma-evolution/exploration-panel.tsx`, dentro de `/detroid/temporadas`): se elige un capítulo terminado y otro puesto; se juega paso a paso, se marcan las opciones que sólo ese puesto veía y al final se comparan ambas rutas (con el texto de cada opción) y la diferencia de métricas. Sólo usa la acción `explore`: no guarda ni cambia el intento.
- **Navegación**: el panel principal de Prisma (`/detroid`, «Espacios de Prisma») muestra «Temporadas · tu trayectoria de 12 meses» cuando `CODEZERO_PRISMA_SEASONS=1`; la página de temporadas enlaza de vuelta a `/detroid`. La bandera vive en `flags.ts`, sin dependencias de servidor.
- **Aprobación editorial**: el propietario del producto aprobó el 2026-10-30 el texto es-MX de los 36 capítulos. Todos pasan a `published` y la aprobación queda en `editorial-approvals.ts` con la huella exacta de cada versión. Una prueba impide publicar contenido cuya huella no esté aprobada, y cualquier versión nueva necesitará una aprobación nueva. **La aprobación no cubre traducciones.**

## 3h. Traducción al inglés

- 561 textos de los 36 capítulos (escenas, opciones y lecciones) más las 25 incógnitas que usa la reflexión, en `lib/prisma-evolution/narrative/translations/`. Una prueba exige el 100 % de cobertura y rechaza claves sobrantes.
- La traducción vive **fuera** de los capítulos aprobados: traducir no cambia el texto es-MX ni su huella editorial.
- El identificador de variante ya no depende del texto (sólo de la estructura), así que un mismo intento se reproduce igual en español y en inglés.
- También en inglés: la reflexión, la revisión semestral y la anual, la pantalla de juego y la de exploración. El servidor elige el idioma con `localeContext()` del usuario.
- **Estado editorial: `published`.** El propietario del producto aprobó el inglés el 2026-10-30. La aprobación queda en `TRANSLATION_APPROVALS` con la huella de toda la traducción; cualquier cambio posterior rompe la prueba hasta registrar una nueva aprobación. Portugués y francés siguen mostrando es-MX.
- Corrección de paso: la recomendación en español mostraba el identificador interno de la dimensión (`customer`); ahora muestra «cliente», «ética», etc.

## 3f. Registro de versiones históricas

`history.ts` guarda cada versión que llegó a un participante (`RETIRED_VERSIONS`, estado `retired`) con huella congelada en `RETIRED_LOCK`. `replaySeason(..., versionResolver())` reproduce un intento guardado con la versión exacta en que se jugó; sin el registro, la versión antigua se rechaza (`VARIANT_MISMATCH`). Los intentos nuevos siempre arrancan en la versión vigente. Primer caso: `pe-s04-c2@1`, reconstruida y verificada por huella. Probado: un intento guardado en v1 conserva la semántica v1 (la versión falsa sigue activa) y uno nuevo aplica la v2. La API ya usa el registro.

## 3d. Servicio de aplicación (preparación de integración)

`season-service.ts`: `start`, `view`, `decide` sobre un puerto `SeasonRepository` con concurrencia optimista (`REVISION_CONFLICT`), propiedad del intento (`ATTEMPT_NOT_FOUND` para otro actor), idempotencia del motor y reflexión automática al cerrar cada capítulo. Sólo persiste comandos e ids compilados. Incluye `memoryRepository()` para pruebas.

## 3e. Integración en la app (desactivada por defecto)

| Pieza | Archivo | Estado |
|---|---|---|
| Interruptor | `CODEZERO_PRISMA_SEASONS=1` **y** Detroid habilitado | sin la variable, ruta y página responden 404 |
| Sesión | `lib/prisma-evolution/narrative/server.ts` reutiliza `personalDetroidSession()` | mismos requisitos de autenticación y entitlement; no crea permisos nuevos |
| API | `app/api/prisma-evolution/season/route.ts` (`GET ?id=`, `POST start/decide`) | decodificación estricta, rate limit, errores sin detalles internos |
| Persistencia | `supabase-season-repository.ts` + `docs/prisma-evolution/migrations-draft/prisma_season_attempts.sql` | migración en **borrador**, fuera de `supabase/migrations`; sólo `service_role` |
| Pantalla | `app/detroid/temporadas/` + `app/components/prisma-evolution/season-player.tsx` | perspectiva, experiencia, consentimiento de comparación, razón y confianza por decisión, reflexión al cerrar capítulo; objetivos táctiles de 48 px, una columna en móvil, tokens Orbit X |

**Estado de la migración (2026-10-30):** aplicada en **`garciloga-qa`** y, por petición explícita del propietario, en producción **`codezero`**; en ambos queda registrada como `prisma_season_attempts`. La misma verificación pasó en los dos proyectos:
- `anon` y `authenticated` no pueden ejecutar la función ni leer la tabla; sólo `service_role`; RLS activo.
- Prueba funcional en transacción revertida: crear el intento, rechazar un duplicado, actualizar con la revisión esperada, rechazar una revisión obsoleta, leer, y que otro dueño no pueda leerlo. Pasó completa y la tabla quedó vacía.

El SQL sigue en `migrations-draft/` y no en `supabase/migrations/`: ya está aplicado en ambos proyectos, y su guarda (`PRISMA_SEASON_SCHEMA_PREEXISTS`) haría fallar un despliegue que intentara aplicarlo otra vez. Si el equipo quiere el historial en `supabase/migrations/`, debe registrarlo como ya aplicado, no volver a ejecutarlo.

**Vista previa QA en Vercel (2026-10-30):** variables limitadas a Preview de la rama `feat/prisma-evolution-f2-narrativa`, siguiendo el esquema de `feat/detroid-chat-06-integracion`: URL y clave publicable de `garciloga-qa`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF`, `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_WORKSPACE_PRODUCTION=0`, `CODEZERO_DETROID=1`, `CODEZERO_DETROID_EXPERIENCE=1`, `CODEZERO_PRISMA_SEASONS=1`. Falta `SUPABASE_SECRET_KEY` de QA para esa rama (es sensible y debe añadirla una persona del equipo); sin ella, la vista previa no puede guardar intentos.

La función de temporadas sigue **apagada** en la app mientras `CODEZERO_PRISMA_SEASONS` no valga `1`: la tabla existe en producción, pero nadie puede usarla todavía.

La perspectiva elegida (empleado, Team Leader, administrador) es narrativa: no cambia permisos ni puesto real.
Verificado: `tsc` sin errores en todo el repositorio, `next build` compila ambas rutas, pruebas con un RPC falso. **No verificado:** flujo autenticado en navegador y dispositivo Android.

## 4. Reflexión y comparación

- `reflect()` tras cada capítulo: incógnitas con las que se decidió, efectos diferidos disparados, si se usó una ruta de recuperación, lecciones nuevas, ganchos próximos y una recomendación concreta (dimensión no considerada o lección a practicar).
- `compareAttempts()` exige `comparisonAuthorized` en **ambos** intentos; reporta punto de divergencia, diferencia de métricas, banderas y relaciones.

## 5. Controles editoriales, versionado y localización

- Estados: `draft → in_review → approved → published → retired`. Sólo `approved|published` es jugable (`CHAPTER_NOT_PLAYABLE`).
- `EDITORIAL_LOCK` guarda la huella de cada capítulo aprobado; cambiar texto o lógica sin subir `contentVersion` rompe la prueba. Los intentos antiguos conservan su id/versión compilados.
- `es-MX` es autoritativo; `localizationCoverage()` reporta la cobertura real de `en` (parcial hoy: títulos de capítulo y ganchos). No se inventan traducciones.

## 6. Catálogo editorial de 12 hitos mensuales

Definido en `catalog.ts` (`MONTHLY_CATALOG`) con competencias, decisiones clave, consecuencias, ganchos que consume, foco por puesto y prácticas semanales (capítulos Detroid heredados). **Los 12 meses están implementados y probados.**

| Mes | Hito | Etapa heredada | Estado |
|---|---|---|---|
| 1 | Lumen en tensión | understand | implementado |
| 2 | Precedentes | diagnose | implementado |
| 3 | Entregar lo prometido | prioritize | implementado |
| 4 | Auditoría | consequences | implementado |
| 5 | Calidad bajo escala | execute | implementado |
| 6 | Dependencias cruzadas | coordinate | implementado |
| 7 | Revisión semestral y reflexión | demonstrate | implementado |
| 8 | Explorar otro puesto | explore | implementado |
| 9 | Crisis reputacional | consequences | implementado |
| 10 | Presupuesto del año siguiente | prioritize | implementado |
| 11 | Liderar el cambio | execute | implementado |
| 12 | Trayectoria integrada | demonstrate | implementado |

## 7. Escalabilidad

Condiciones declarativas (`roles`, `experience`, `flag`, `relation*`, `all/any`), compilación cacheable por hash de variante, consecuencias como datos (`carry`) y ganchos por mes permiten crecer a cientos de situaciones sin bucles ni contenido duplicado: una situación nueva sólo declara qué estado consume y qué estado produce.

## 8. Pendiente (no declarado como terminado)

- Activar `CODEZERO_PRISMA_SEASONS=1` en el entorno QA y probar el flujo autenticado en navegador y Android.

## 9. Avance del frente (verificable)

| Bloque | Peso | Estado | Aporte |
|---|---|---|---|
| Contrato narrativo + compilador sobre motor F1 | 15 % | implementado y probado | 15 % |
| Temporada vertical (3 capítulos, rutas, eventos condicionales) | 20 % | implementado y probado | 20 % |
| Reflexión + comparación autorizada + revisión semestral | 8 % | implementado y probado | 8 % |
| Controles editoriales, versionado (incluido registro histórico), localización | 7 % | implementado y probado; inglés al 100 % y aprobado | 7 % |
| Catálogo 12 meses | 5 % | diseñado | 5 % |
| Contenido meses 2–12 | 30 % | meses 2–12 implementados y probados (11 de 11) | 30 % |
| Integración UI/API/persistencia | 15 % | ruta, pantallas, navegación, adaptador; migración aplicada y verificada en QA | 14 % |
| **Total** | 100 % | | **99 %** (entrega 1: +54 %; 2: +3 %; 3: +6 %; 4: +6 %; 5: +3 %; 6: +3 %; 7: +3 %; 8: +2 %; 9: +3 %; 10: +3 %; 11: +3 %; 12: +2 %; 13: +3 %; 14: +2 %; 15: +2 %; 16: **+1 %**) |
