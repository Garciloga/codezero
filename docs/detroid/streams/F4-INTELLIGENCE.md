# Frente 4 · Inteligencia profesional y empresarial (G3 · G2 · G6 · G13 · G17)

Fecha: 26 octubre 2026 · Rama: `work/detroid-262-intelligence` (base `detroid` @ `fd8be3c`, PR #262 OPEN/DRAFT).
Sin merge a `detroid` ni a producción. Sin SQL, tablas, endpoints, flags, despliegues ni datos remotos.

Estados usados: **especificado / implementado / probado (local) / desplegado**. Nada de este frente está desplegado.

## 1. Auditoría inicial — qué ya existía (no se recreó)

| Pieza | Estado encontrado | Decisión F4 |
| --- | --- | --- |
| `lib/competency-matrix.ts` | 10 claves canónicas, niveles 0–4, `summarizeCompetency`, perfiles por puesto, regla de independencia y revisión humana. | **Sin tocar el cálculo.** Solo se añaden metadatos versionados (`COMPETENCY_DEFINITIONS_VERSION`, `LEVEL_SEMANTICS`, `isCompetencyKey`). |
| `lib/detroid/competency-view.ts` | Contrato canónico v1 (scope, deduplicación por id, `validatedLevel`, `coverageState`, `sourceRefs`). | Extendido de forma aditiva a **v2** (ver §8). |
| `lib/detroid/evidence-candidates.ts` | Candidatos `pending_human_review` desde decisiones terminadas; `independentKey` por familia de caso. | Reutilizado tal cual (pasaporte, laboratorio). |
| `lib/detroid/evidence-mapping.ts` | Correspondencia editorial del capítulo CS→AM. | Añadido registro `DETROID_EVIDENCE_MAPPINGS` y `detroidNodeProvenance`. |
| `lib/role-training-reader.ts` / `-server.ts` | Lector con sesión RLS, membresía activa, `learning_evidence_history`, vista canónica. | Reutilizado; **sin cambios**. |
| `lib/professional-passport.ts` + `/pasaporte` | `passportStatus`, habilidades, proyectos revisados, `/portfolio`, `/certificates`, procedencia canónica. | Extendido (historial, etapas, evolución, casos, experiencias Detroid); `passportStatus` intacto. |
| `lib/development-plan.ts` | Metas 1–3 por plan, estados `proposed/accepted/commented`. | Reutilizado: solo planes **aceptados** alimentan recomendaciones. |
| `lib/home-insights.ts` | Filas autorizadas por miembro, brechas medidas (≥3 evidencias), línea de tiempo. | No duplicado: G13 opera sobre vistas canónicas y **solo agrega** (sin filas por persona). |
| `lib/role-training-content.ts` (`suggestedUnits`) | Sugerencia estática de 3 unidades por competencia. | Sustituible por el recomendador; `suggestedUnits` se conserva en `CompetencyPanel`/`SkillsUniverse`. |
| `lib/career-guidance.ts` (26 dimensiones) | Preferencias/afinidades exploratorias. | Relación editorial `related_preference`/`no_equivalent`, `grantsLevel:false`. **No se equiparan.** |
| 19 cursos / 351 unidades (PR #263) | `DRAFT_COURSES`, borradores. | Catalogados como `draft`: auditables, **nunca recomendados**. |
| `app/components/enterprise/competency-*` | `competency-map`, `competency-panel`, `competency-provenance`. | Se añaden `competency-recommendations` y `competency-history`; los existentes no cambian. |

Duplicados detectados y evitados: segunda matriz de habilidades (se usa registro sobre la canónica); segundo cálculo de nivel (todo pasa por `competencyProfile`/`canonicalCompetencyView`); lógica propia de "último registro por caso" (el pasaporte usa la evidencia retenida por `summarizeCompetency`); `ASSIGNABLE_COMPETENCIES` (ya duplica las claves en el dominio de asignaciones, fuera de F4: se señala, no se toca); segundo motor de escenarios para el laboratorio (se reutiliza `validateEvidenceMapping`).

## 2. Bloques entregados

### Bloque G3 · Mapa universal (P1, prioridad 1)

- **Subfunciones:** definiciones versionadas y semántica 0–4; correspondencias versionadas actividad→competencia (477 vínculos: role training, rutas profesionales, casos semanales, drills Lote 5, nodos Detroid); procedencia por nodo Detroid (`scenario@version#node`, criterio, rúbrica); competencias por puesto; relaciones transferibles entre puestos; cantidad y diversidad de evidencia; estados `no_data / unreviewed / pending_review / reviewed`; comparación por fecha y contexto; lecturas `as-of`; relación no equivalente con preferencias de carrera.
- **Archivos:** `lib/competency-matrix.ts` (aditivo), `lib/competency-registry.ts` (nuevo), `lib/detroid/competency-view.ts`, `lib/detroid/evidence-mapping.ts`.
- **Reglas:** prácticas (`role_skill_drill`) y decisiones Detroid (`detroid_node`) **no pueden** declararse fuente de historial canónico (`PRACTICE_CANNOT_FEED_HISTORY`). Una revisión humana del mismo caso sustituye al registro propio (`awaitingReview` = 0). Comparar requiere mismo contexto, versión de perfil y definiciones; un nivel ausente nunca es cero; una baja se presenta como cambio de evidencia, no juicio de desempeño.
- **Progreso propio G3:** ~55 %. **Pendiente real:** traducción de descripciones de definiciones a EN/PT/FR, registro editorial persistente de correspondencias (F2), adaptador de cursos editoriales publicados (no tienen vínculo de competencia hoy), decisión editorial firmada de la tabla de dimensiones de carrera.

### Bloque G2 · Academia adaptativa

- **Subfunciones:** recomendador determinista y explicable (`lib/learning-recommendations.ts`), adaptador del catálogo real (`lib/learning-recommendation-catalog.ts`), lector de servidor (`lib/learning-recommendations-reader.ts`), panel en `/competencies`.
- **Orden (roadmap E2.2):** reevaluación vencida (caso distinto, base revisada ≥30 días) → meta de plan aceptado → evidencia insuficiente para el objetivo → brecha observada con revisión → diversificar casos → inicio exploratorio (sin perfil ni datos).
- **Elegibilidad (excluye y audita):** `not_published` (borradores #263, casos semanales futuros, módulo desactivado), `not_entitled` (rutas no comunes sin plan Pro/Enterprise/rol owner-admin, mismo gate que `/role-training`; usuario inactivo ⇒ solo tronco común), `already_completed`, `awaiting_review`, `already_assigned`, `dismissed`, `snoozed`, `prerequisite_pending`, `no_competency_link`.
- **Garantías:** máx. 3; una por competencia (sin consejos contradictorios); cada actividad una vez; si la competencia tiene revisión humana pendiente se suprime más práctica; objetivo cumplido no se refuerza; un ejercicio no se propone para brechas >1; `isAssignment:false`, `changesLevels:false`; incertidumbre `low/medium/insufficient`; aviso de idioma en vez de ocultar contenido solo en español.
- **Controles:** ignorar / posponer 7 días en el dispositivo (clave por versión + usuario + contexto). **No** se sincroniza con la organización. Persistencia durable = solicitud a F2 (§7).
- **Progreso propio G2:** ~40 %. **Pendiente:** controles durables, catálogo editorial publicado (`published-courses-server`) con vínculos de competencia, superficie en `/inicio` y Android, informe para líder autorizado.

### Bloque G6 · Pasaporte profesional

- **Subfunciones:** etapas `practice / provisional / reviewed` por registro; historial autorizado con `superseded` (corrección) y `reevaluationOf`; evolución mensual de nivel validado (lecturas `as-of` canónicas); afirmación del pasaporte (`validated / pending_review / in_practice / no_data`); casos y entregables revisados únicos por caso independiente; experiencias Detroid agregadas por familia de caso (`practice_pending_review`, `grantsValidatedCompetency:false`, `grantsCertificate:false`); comparación por rúbrica/fecha vía `compareCompetencyViews`; competencias transferibles vía registro.
- **Archivos:** `lib/professional-passport.ts`, `app/components/enterprise/competency-history.tsx`, `app/pasaporte/page.tsx` (una sección adicional, mismo snapshot y mismo reloj que la procedencia ⇒ paridad con `/competencies`).
- **No se conceden diplomas ni certificados** por simulaciones; `certificates` sigue separado.
- **Exportación (solo propuesta, NO implementada):** PDF/JSON generado bajo demanda por la persona titular; alcance elegido (competencias, periodo, contexto); token opaco de un solo propósito, almacenado como hash, con caducidad corta (≤30 días) y revocación inmediata; verificación en servidor con sesión o token, nunca URL pública indexable; registro de auditoría de emisión/acceso/revocación; revocación automática al perder membresía o cambiar de organización; nunca historial corporativo a terceros por defecto; firma criptográfica solo tras modelo de amenaza. Requiere tabla y endpoint ⇒ F2.
- **Progreso propio G6:** ~45 %. **Pendiente:** consumir experiencias Detroid reales (requiere lector autorizado de intentos de F2), exportación, comparación visual por rúbrica en UI (F3 para Detroid).

### Bloque G13 · Gemelo digital de competencias (desacoplado)

- **Subfunciones:** `teamCoverage` (denominadores, objetivo cumplido, brecha revisada, evidencia insuficiente, revisión pendiente, lectura no disponible, cotas `lower/upper` de cobertura), supresión de poblaciones `< 5` (mínimo no reducible por parámetro ni filtro), rechazo de vistas de otro contexto (`CROSS_CONTEXT_VIEW`), exclusión de inactivos, `coverageEvolution`, `hypotheticalCoverage` etiquetado (`isPrediction:false`, acotado a personas alcanzables).
- **Archivo:** `lib/competency-coverage.ts`. Sin filas por persona, sin ranking, `disclaimer: training_coverage_not_productivity`.
- **Progreso propio G13:** ~25 %. **Pendiente:** lector autorizado de vistas por equipo (reutilizar permisos/filtros de `home-insights-server`), supresión complementaria entre segmentos, UI empresarial, invalidación de caché al cambiar membresía.

### Bloque G17 · Laboratorio corporativo (dominio)

- **Subfunciones:** plantilla de caso por puesto (`LabCaseTemplate`) validada contra el escenario (`validateEvidenceMapping`), puestos existentes y criterios de revisión humana 1:1 con los criterios de la rúbrica; `templatesForPosition`; `proposeLabAssignments` (propuestas, `requiresLeaderApproval`, orden neutral por id, omite inactivos, otro tenant, repetición de familia ya revisada y revisión pendiente); `participantEvaluationPlan` (una revisión por participante y criterio; resultado compartido no atribuible); `coachingSuggestions`.
- **Archivo:** `lib/corporate-lab.ts`. Motor narrativo (F1), API/persistencia (F2) y UI (F3) fuera de alcance.
- **Progreso propio G17:** ~20 %. **Pendiente:** catálogo de plantillas aprobado editorialmente, persistencia de propuestas/revisiones (F2), seguimiento de aprendizaje post-caso.

## 3. Archivos modificados

Modificados: `lib/competency-matrix.ts`, `lib/detroid/competency-view.ts`, `lib/detroid/evidence-mapping.ts`, `lib/professional-passport.ts`, `lib/localization/competency-provenance.ts`, `app/competencies/page.tsx`, `app/pasaporte/page.tsx`.
Nuevos: `lib/competency-registry.ts`, `lib/learning-recommendations.ts`, `lib/learning-recommendation-catalog.ts`, `lib/learning-recommendations-reader.ts`, `lib/competency-coverage.ts`, `lib/corporate-lab.ts`, `app/components/enterprise/competency-recommendations.tsx`, `app/components/enterprise/competency-history.tsx`, `tests/f4-*.test.mjs` (4), este documento.
No tocados: servicio de intentos, API, motor puro, React de Detroid, SQL, rutas de revisión académica (F2), `role-training-reader/server`.

## 4. Distinción obligatoria en todos los contratos

| Concepto | Dónde vive | Puede cambiar un nivel |
| --- | --- | --- |
| Evidencia provisional | `evidenceStage = provisional`, candidatos Detroid `pending_human_review` | No |
| Evidencia revisada | `evidenceStage = reviewed` (manager/admin sin error crítico) | Solo vía regla canónica |
| Nivel validado | `validatedLevel` de `canonicalCompetencyView` | Es el resultado de la regla |
| Recomendación | `recommendLearning` (`state: proposed`, `isAssignment:false`) | No |
| Asignación | Tablas existentes (`learning_assignments`), decisión humana | No |
| Resultado hipotético | `hypotheticalCoverage` (`kind: hypothetical`, `isPrediction:false`) | No |

## 5. Contrato de lectura publicado para F3 (vistas compartidas con Detroid)

`canonicalCompetencyView` **contractVersion 2** (aditivo sobre v1; campos v1 sin cambios):

```ts
{ contractVersion: 2; context; profileVersion; definitionsVersion: 'competency-definitions-v1'; readAt;
  competencies: Array<v1Row & {
    reviewState: 'no_data'|'unreviewed'|'pending_review'|'reviewed';
    evidenceDiversity: { activities; kinds: EvidenceKind[]; humanReviewed; independentAssistance; awaitingReview; withCriticalErrors };
  }> }
```

Además: `compareCompetencyViews(before, after)`, `competencyViewsAsOf(...)`, `detroidNodeProvenance()`, `passportDetroidExperiences(proposals)`. F3 presenta; no recalcula ni infiere niveles desde decisiones.

## 6. Contratos necesarios de otros frentes

- **F2 (API/persistencia):** (a) controles durables de recomendaciones (`dismissed/snoozed`, por usuario+contexto, auditoría, sin visibilidad para la organización); (b) lector autorizado de intentos terminados + mapping para alimentar `passportDetroidExperiences` en `/pasaporte`; (c) exportación privada y revocable del pasaporte (§G6); (d) persistencia de propuestas de laboratorio, revisiones por participante y resultado compartido; (e) lectura por equipo de vistas canónicas bajo RLS del líder para G13.
- **F1 (motor narrativo):** nuevas versiones de escenario deben registrar su `EvidenceMapping` en `DETROID_EVIDENCE_MAPPINGS` (una entrada por versión).
- **F3 (UI Detroid):** consumir el contrato v2 y las experiencias Detroid con etiqueta "práctica · revisión pendiente".
- **Editorial:** vínculos de competencia para cursos editoriales publicados; firma de la tabla de dimensiones de carrera.

## 7. QA ejecutado (local, rama `work/detroid-262-intelligence`)

| Comprobación | Resultado |
| --- | --- |
| `npx tsc --noEmit` (typecheck) | **PASS** (exit 0) |
| `node --test tests/f4-*.test.mjs` (4 archivos nuevos) | **38/38 PASS** |
| `node --test tests/f4-*.test.mjs tests/detroid-*.test.mjs tests/enfoque-experience.test.mjs tests/localization-quality.test.mjs` | 180/181; el único fallo es preexistente (abajo) |
| `npm test` (suite global, estado final) | **1907/1911**; 4 fallos **preexistentes** (abajo) |
| `npm run build` (prebuild con sus suites + Next build) | **PASS**: TypeScript OK, 225/225 páginas estáticas |

Cobertura de los casos pedidos: consistencia del perfil (paridad exacta con `competencyProfile`); no duplicación de evidencia (ids duplicados, payload conflictivo, repeticiones del mismo caso); revisión corregida (sustitución self→manager, `superseded`); cambio de organización (comparación `different_context`, vistas de otro tenant rechazadas en G13/G17); usuario inactivo (sin entitlement ⇒ solo tronco común; miembros inactivos fuera de G13/G17); datos insuficientes (`no_data`, inicio exploratorio, nunca `0/4`); cursos no publicados (19 borradores excluidos, casos semanales futuros, módulo desactivado); recomendaciones contradictorias (una por competencia, supresión por revisión pendiente y objetivo cumplido); repetición de casos (no suma independencia; familia ya revisada no se propone); diversidad de evidencia; aislamiento multiempresa; historial y procedencia (nodo Detroid versionado, timeline, as-of); regresión del pasaporte (`passportStatus` y secciones existentes).

No ejecutado: Chromium/E2E, Auth/JWT/RLS remoto, advisors SQL, Android. No se declara validez de esos ámbitos.

## 8. Resultados

Fallos preexistentes, reproducidos idénticos en un worktree limpio de `origin/detroid` (`fd8be3c`) sin cambios de F4:

1. `brand-polish` · isotipo aprobado.
2. `desktop-readability-20261024` · menú compacto.
3. `localization-quality` · cadenas sin traducir en `app/decisions/page.tsx`, `lib/detroid/{academic-evidence,campaign,practice-actions,presentation-server}.ts` (base Detroid). La primera corrida de F4 añadía 12 cadenas propias (`LEVEL_SEMANTICS`); se convirtieron a códigos y la auditoría ya no reporta archivos de F4.
4. `public-editorial-refresh` · CTA QA Android.

Intermitente: `detroid-academic-evidence` "feedback pagination…" (`REVIEW_CONFLICT`) falló en la base y en la primera corrida global de F4; pasó en la corrida final. No se atribuye a F4 ni se declara resuelto.

`docs/localization-section-sizes.json` lo regenera el prebuild (`scripts/localization-sections.mjs`) por las cadenas nuevas de F4; en la base no hay deriva.

## 9. Progreso propio de F4

| Epic | Implementado + probado local | Estimación propia |
| --- | --- | --- |
| G3 Mapa universal | Registro, correspondencias, procedencia por nodo, estados, diversidad, comparación as-of | ~55 % |
| G2 Academia adaptativa | Recomendador, catálogo real con gates, lector RLS, panel con ignorar/posponer local | ~40 % |
| G6 Pasaporte | Historial, etapas, evolución, casos, experiencias Detroid (dominio), sección en `/pasaporte` | ~45 % |
| G13 Gemelo | Modelo agregado, supresión, evolución, hipotético (dominio, sin UI) | ~25 % |
| G17 Laboratorio | Plantillas, criterios, propuestas, evaluación diferenciada, acompañamiento (dominio) | ~20 % |
| **F4 global (ponderado G3 > G2/G6 > G13/G17)** | | **~40 %** |

Estimaciones propias sin denominador validado externamente; no suman al 27 % D1–D14 del PR #262 ni lo modifican.


## 10. Bloque 2 (27 oct 2026)

- **Epic/subfunción:** G13 lector autorizado + presentación agregada; G3 semántica de niveles 0–4 localizada (ES/EN/PT/FR) visible en la procedencia.
- **Archivos:** nuevos `lib/competency-coverage-reader.ts`, `app/components/enterprise/competency-coverage.tsx`, `tests/f4-coverage-reader.test.mjs`; modificados `lib/localization/competency-provenance.ts` (copias `coverage` y `levels`), `app/components/enterprise/competency-provenance.tsx` (leyenda de niveles), `tests/detroid-competency-provenance.test.mjs` (mock del nuevo import).
- **Reutilizado:** sesión RLS de `workspaceUser`, comprobación actor/organización activa de `role-training-reader`, `readWorkspacePages`, `canonicalCompetencyView`, `teamCoverage`.
- **Duplicado evitado:** `/teams/[org]/readiness` mide **práctica de drills por persona** (`enterprise-readiness`); G13 mide **evidencia canónica agregada**. No se reemplaza ni se toca esa página.
- **Decisión:** el lector exige `authorizedUserIds` de la misma autoridad que concede historial al líder; quien queda fuera se excluye (no cuenta como cero). Lecturas parciales ⇒ `COVERAGE_DATA_UNAVAILABLE` (no se sesga el denominador). Sin `service_role`.
- **No cableado a página:** las páginas `/teams/*` no son de F4 y los permisos empresariales siguen inestables. Punto de integración propuesto: sección en `/teams/[org]/readiness` o `/inicio` modo `company`, pasando las personas ya autorizadas por `organizationView`.
- **Contrato F2:** confirmar que `organization_team_members` y `learning_evidence_history` bajo `training_history_read` devuelven exactamente el conjunto autorizado al líder; RPC agregada si la lectura completa por organización resulta costosa.
- **Pruebas:** `tsc --noEmit` PASS; `npm run build` PASS (225/225); `tests/f4-*.test.mjs` + provenance + localization-quality: 51/52, único fallo preexistente (§8). Auditoría de traducciones: 0 problemas en archivos F4.
- **Progreso propio:** G13 ~35 %, G3 ~60 %; F4 global ~43 %.
- **Pendiente real:** cableado en página empresarial tras permisos estables, supresión complementaria entre segmentos, invalidación de caché por cambio de membresía.

## 11. Bloque 3 (27 oct 2026)

- **Epic/subfunción:** G17 catálogo aprobado de plantillas por puesto y criterios de revisión humana localizados.
- **Archivos:** `lib/corporate-lab.ts` (`LAB_CASE_TEMPLATES`: caso CS→AM v1 para `customer_success`, `account_manager`, `key_account_manager`, `onboarding`), `lib/localization/competency-provenance.ts` (`labCriterionCopy`, ES/EN/PT/FR), `tests/f4-coverage-lab.test.mjs`.
- **Reutilizado:** `FIRST_CHAPTER_EVIDENCE_MAPPING` (correspondencia editorial ya aprobada) y `validateEvidenceMapping`; no se crea un árbol ni un motor nuevo.
- **Regla:** solo entran casos con mapping editorial aprobado; cada criterio exige revisión humana y describe qué se examina, nunca una respuesta correcta.
- **Contratos:** F1 debe añadir una plantilla solo junto con su mapping versionado; F2 persistirá propuestas/revisiones; la selección de puestos adicionales requiere decisión editorial.
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 43/43 PASS; auditoría de traducciones 0 problemas F4; `npm run build` PASS (225/225).
- **Progreso propio:** G17 ~28 %; F4 global ~45 %.
- **Pendiente real:** más plantillas (requieren capítulos de F1), seguimiento de aprendizaje post-caso con datos de F2.

## 12. Bloque 4 (27 oct 2026)

- **Epic/subfunción:** G6 competencias transferibles en `/pasaporte`.
- **Archivos:** `lib/competency-registry.ts` (`relatedPositions`), `app/components/enterprise/competency-transfer.tsx` (nuevo), `app/pasaporte/page.tsx` (una sección), `lib/localization/competency-provenance.ts` (copia `transfer`, 4 idiomas), pruebas en `tests/f4-competency-intelligence.test.mjs` y `tests/f4-competency-ui.test.mjs`.
- **Reutilizado:** `transferableCompetencies`, perfiles publicados ya leídos por `trainingPerson` (última versión por puesto), vista canónica, títulos de `ROLE_WORKFLOWS` y el mapa de carrera existente (`/role-training/career-map?position=`).
- **Reglas:** puestos con ≥2 competencias de foco alto compartido, máximo 3, orden por foco compartido y clave; estado solo desde nivel validado; sin puntuación de aptitud, elegibilidad ni oferta. Sin perfil actual o sin relaciones, la sección no se muestra.
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 45/45 PASS; auditoría de traducciones 0 problemas F4; `npm run build` PASS (225/225).
- **Progreso propio:** G6 ~50 %; F4 global ~47 %.
- **Pendiente real:** experiencias Detroid reales y exportación (contratos F2).

## 13. Bloque 5 (27 oct 2026)

- **Entrega:** especificación de contratos para F2 en `docs/detroid/streams/F4-CONTRACT-REQUESTS-F2.md`: C1 controles durables de recomendaciones, C2 lector de intentos terminados para el pasaporte, C3 exportación privada y revocable, C4 persistencia del laboratorio, C5 lectura agregada de cobertura.
- **Base verificada en el repositorio:** autoridad `codezero_private.organization_access` (política `training_history_read`), tablas `learning_assignments` y `learning_development_plans`, paginación estable del índice privado de intentos (#262 bloque 19).
- **Sin código ni SQL instalado**; bocetos ilustrativos, F2 decide esquema y migraciones.
- **Progreso propio:** sin cambio funcional; F4 global ~47 %.

## 14. Bloque 6 (27 oct 2026)

- **Epic/subfunción:** G13 supresión complementaria y evolución por periodo desde una sola lectura autorizada.
- **Archivos:** `lib/competency-coverage.ts` (motivo `complement_too_small`), `lib/competency-coverage-reader.ts` (`readTeamCoverageSeries`; `readTeamCoverage` delega en ella), `app/components/enterprise/competency-coverage.tsx`, `lib/localization/competency-provenance.ts` (texto `complement`, 4 idiomas), pruebas en `tests/f4-coverage-lab.test.mjs` y `tests/f4-coverage-reader.test.mjs`.
- **Regla:** si un filtro (equipo/puesto) deja fuera entre 1 y k−1 personas activas, toda la lectura filtrada se oculta: compararla con el total revelaría ese grupo pequeño. La lectura sin filtro no cambia.
- **Serie:** una lectura RLS, cálculo canónico as-of por fecha sobre el mismo roster autorizado ⇒ periodos comparables con el mismo denominador; fechas inválidas ⇒ `null`.
- **Límite conocido:** la protección cubre la diferencia filtrado vs. total en una misma lectura; combinaciones de varios filtros o lecturas en fechas con roster distinto requieren control en servidor (C5).
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 47/47 PASS; auditoría de traducciones 0 problemas F4; `npm run build` PASS (225/225).
- **Progreso propio:** G13 ~42 %; F4 global ~49 %.

## 15. Estado consolidado (27 oct 2026, tras bloques 1–6)

Sustituye la tabla de §9 como referencia vigente.

| Epic | Implementado + probado local | Bloqueado por | Propio |
| --- | --- | --- | --- |
| G3 Mapa universal | Registro versionado (477 vínculos), procedencia por nodo, estados, diversidad, comparación as-of, semántica 0–4 localizada | Decisión editorial (dimensiones de carrera, vínculos de cursos editoriales) | ~60 % |
| G2 Academia adaptativa | Recomendador, catálogo real con gates, lector RLS, panel en `/competencies` | C1 (controles durables), vínculos de cursos publicados | ~40 % |
| G6 Pasaporte | Historial, etapas, evolución, casos, transferibles, experiencias Detroid (dominio) | C2 (intentos), C3 (exportación) | ~50 % |
| G13 Gemelo | Modelo agregado, supresión mínima y complementaria, serie por periodo, lector RLS, componente | C5 + permisos empresariales para cablear página | ~42 % |
| G17 Laboratorio | Plantillas aprobadas, criterios localizados, propuestas, evaluación diferenciada, acompañamiento | C4, capítulos nuevos de F1 | ~28 % |
| **F4 global** | | | **~49 %** |

Pruebas F4: 47/47 PASS (`tests/f4-*.test.mjs`); typecheck y build (225/225) PASS en cada bloque; suite global con 4 fallos preexistentes de `detroid` (§8). Nada desplegado.

**Siguiente trabajo propio desbloqueado: ninguno sustancial.** Lo restante requiere respuesta de F2 (C1–C5), F1 (capítulos/mappings) o decisión editorial/de producto.

## 16. Bloque 7 (27 oct 2026) · Propuesta editorial curso→competencia

- **Epic/subfunción:** G3 correspondencias para los 19 cursos de Academia (#263, publicados por #266 en `main`), prerequisito de G2.
- **Hallazgo:** `lib/draft-expanded-curriculum.ts` asigna a cada nivel de **todos** los cursos el mismo conjunto de seis focos que reparte las 10 competencias por igual; derivar vínculos automáticamente daría "las 10" para cada curso. La relevancia por curso es una decisión editorial.
- **Archivos:** `lib/academy-competency-links.ts` (nuevo: `ACADEMY_COURSE_LINK_PROPOSAL`, 19 cursos, 1–3 competencias primarias, `approvedBy/approvedAt` nulos), `lib/competency-registry.ts` (fuente `academy_course`, solo vínculos aprobados, `feedsCanonicalHistory:false`), prueba en `tests/f4-competency-intelligence.test.mjs`.
- **Regla:** sin aprobación del propietario la propuesta no llega al registro ni al recomendador; la validación exige los 19 cursos, sin duplicados y aprobación con fecha. Aun aprobados, los cursos siguen `requires_assignment` en G2 y no escriben evidencia hasta que F2 conecte su revisión humana con `learning_evidence_history`.
- **Decisión pendiente (propietario/editorial):** revisar y aprobar la tabla por curso (`lib/academy-competency-links.ts`).
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 49/49 PASS; auditoría de traducciones 0 problemas F4; `npm run build` PASS (225/225).
- **Progreso propio:** G3 ~62 %; F4 global ~50 %.

## 17. Bloque 8 (27 oct 2026) · Aprobación de la tabla curso→competencia

- **Decisión:** el propietario aprobó sin cambios la tabla de §16 (19 cursos). Registrada en `lib/academy-competency-links.ts` como `approvedBy: 'owner:Garciloga'`, `approvedAt: '2026-10-27'`.
- **Efecto:** el registro G3 incluye 19 vínculos `academy_course` (`practice_only`, `feedsCanonicalHistory:false`); `competencyCorrespondences` ya cuenta cursos de Academia por competencia.
- **Sin cambio en G2:** los cursos siguen excluidos con `requires_assignment`; una sugerencia no abre ni asigna. Tampoco escriben evidencia hasta que F2 conecte su revisión humana con `learning_evidence_history`.
- **Siguiente uso posible (requiere decisión de producto):** proponer al líder, dentro de su flujo de asignación existente, el curso cuyo vínculo coincide con una brecha observada (propuesta, nunca asignación automática).
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 49/49 PASS; `npm run build` PASS (225/225).
- **Progreso propio:** G3 ~65 %; F4 global ~51 %.

## 18. Bloque 9 (27 oct 2026) · Propuestas de curso para el flujo de asignación del líder

- **Epic/subfunción:** G2 propuesta de cursos de Academia ante brechas observadas (lógica pura; integración en pantalla queda para el dueño de la vista de asignaciones).
- **Archivos:** `lib/course-assignment-proposals.ts` (nuevo), `tests/f4-course-proposals.test.mjs` (nuevo, 5 pruebas).
- **Entrada:** miembros ya autorizados por RLS con su vista canónica y cursos ya asignados; vínculos aprobados de §17.
- **Reglas:** solo **brecha observada** (nivel validado < esperado, revisión humana, ≥3 casos independientes); evidencia insuficiente, revisión pendiente u objetivo cumplido ⇒ sin propuesta (falta de evidencia no es brecha). Máximo 2 por persona, una por competencia, sin repetir cursos ya asignados. Elección del curso: competencia listada primero → mayor ajuste con el perfil del puesto (suma de niveles esperados de sus competencias) → menos competencias → clave. Énfasis `focused` (brecha 1) o `intensive` (≥2), compatible con `validDraftAssignment`. Orden neutral por id de persona, nunca por tamaño de brecha. `isAssignment:false`, `requiresLeaderApproval:true`, `changesLevels:false`.
- **Integración propuesta (no realizada):** en el formulario de asignación existente, prellenar curso/competencia/énfasis desde una propuesta aceptada por el líder; fecha la decide el líder.
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 54/54 PASS; `npm run build` PASS (225/225).
- **Progreso propio:** G2 ~45 %; F4 global ~52 %.

## 19. Bloque 10 (27 oct 2026) · Consistencia del catálogo

- `lib/learning-recommendation-catalog.ts`: los 19 cursos de Academia exponen las competencias aprobadas (§17) para auditoría; siguen excluidos con `not_published` (gate apagado) o `requires_assignment` (gate encendido). Prueba ajustada en `tests/f4-recommendations-passport.test.mjs`.
- **Pruebas:** `tsc` PASS; `tests/f4-*.test.mjs` 54/54 PASS; `npm run build` PASS (225/225).
- **Estado:** el trabajo propio de F4 que no depende de otros frentes queda completo en este corte (~52 %). Lo restante depende de C1–C5 (F2), permisos empresariales estables, capítulos de F1 y la integración de vistas que no son de F4.
