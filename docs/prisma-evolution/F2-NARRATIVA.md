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

## 4. Reflexión y comparación

- `reflect()` tras cada capítulo: incógnitas con las que se decidió, efectos diferidos disparados, si se usó una ruta de recuperación, lecciones nuevas, ganchos próximos y una recomendación concreta (dimensión no considerada o lección a practicar).
- `compareAttempts()` exige `comparisonAuthorized` en **ambos** intentos; reporta punto de divergencia, diferencia de métricas, banderas y relaciones.

## 5. Controles editoriales, versionado y localización

- Estados: `draft → in_review → approved → published → retired`. Sólo `approved|published` es jugable (`CHAPTER_NOT_PLAYABLE`).
- `EDITORIAL_LOCK` guarda la huella de cada capítulo aprobado; cambiar texto o lógica sin subir `contentVersion` rompe la prueba. Los intentos antiguos conservan su id/versión compilados.
- `es-MX` es autoritativo; `localizationCoverage()` reporta la cobertura real de `en` (parcial hoy: títulos de capítulo y ganchos). No se inventan traducciones.

## 6. Catálogo editorial de 12 hitos mensuales

Definido en `catalog.ts` (`MONTHLY_CATALOG`) con competencias, decisiones clave, consecuencias, ganchos que consume, foco por puesto y prácticas semanales (capítulos Detroid heredados). **Los meses 1 y 2 están implementados**; los meses 3–12 están planificados.

| Mes | Hito | Etapa heredada | Estado |
|---|---|---|---|
| 1 | Lumen en tensión | understand | implementado |
| 2 | Precedentes | diagnose | implementado |
| 3 | Entregar lo prometido | prioritize | planificado |
| 4 | Auditoría | consequences | planificado |
| 5 | Calidad bajo escala | execute | planificado |
| 6 | Dependencias cruzadas | coordinate | planificado |
| 7 | Revisión semestral y reflexión | demonstrate | planificado |
| 8 | Explorar otro puesto | explore | planificado |
| 9 | Crisis reputacional | consequences | planificado |
| 10 | Presupuesto del año siguiente | prioritize | planificado |
| 11 | Liderar el cambio | execute | planificado |
| 12 | Trayectoria integrada | demonstrate | planificado |

## 7. Escalabilidad

Condiciones declarativas (`roles`, `experience`, `flag`, `relation*`, `all/any`), compilación cacheable por hash de variante, consecuencias como datos (`carry`) y ganchos por mes permiten crecer a cientos de situaciones sin bucles ni contenido duplicado: una situación nueva sólo declara qué estado consume y qué estado produce.

## 8. Pendiente (no declarado como terminado)

- Integración en UI/API (`/detroid/experiencia`) y persistencia en Supabase de `SeasonAttempt`: **no implementada**.
- Contenido jugable de los meses 3–12.
- Traducción completa a `en`.
- Modo exploración de otro puesto (mes 8) en UI.
- Revisión editorial humana del texto de la temporada 1 (marcado `approved` a nivel de contrato técnico; requiere visto bueno editorial antes de `published`).

## 9. Avance del frente (verificable)

| Bloque | Peso | Estado | Aporte |
|---|---|---|---|
| Contrato narrativo + compilador sobre motor F1 | 15 % | implementado y probado | 15 % |
| Temporada vertical (3 capítulos, rutas, eventos condicionales) | 20 % | implementado y probado | 20 % |
| Reflexión + comparación autorizada | 8 % | implementado y probado | 8 % |
| Controles editoriales, versionado, cobertura de localización | 7 % | implementado y probado (en parcial) | 6 % |
| Catálogo 12 meses | 5 % | diseñado | 5 % |
| Contenido meses 2–12 | 30 % | mes 2 implementado y probado (1 de 11) | 3 % |
| Integración UI/API/persistencia | 15 % | pendiente | 0 % |
| **Total** | 100 % | | **57 %** (entrega 1: +54 %; entrega 2: **+3 %**) |
