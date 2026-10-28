# Auditoría de los 20 puntos — Maestro 3 (27 oct 2026)

Rama auditada: `feat/detroid-integracion-03-04` (competencias + corporativo). Método: inventario de módulos en `lib/detroid`, cobertura de pruebas, imports hacia sistemas existentes de Garciloga y documentación de cada frente.

**Hallazgo transversal:** ningún archivo fuera de `lib/detroid` importa los módulos de competencias ni de corporativo. Nada de los 20 puntos está expuesto todavía en rutas, handlers o pantallas. Todo lo marcado como "Implementado" existe como lógica TypeScript probada (y, en corporativo, parte con SQL en draft), no como función disponible para usuarios.

Escala: **Implementado** (lógica completa con pruebas) · **Parcial** (existe, falta una pieza clave) · **Falta** (no hay módulo).

## Competencias (inteligencia profesional)

| # | Punto | Estado | Dónde | Qué falta |
|---|---|---|---|---|
| 1 | Mapa universal de competencias | Implementado | `competency-matrix.ts` (canónica), `competency-view.ts`, `competency-catalog-port.ts` | Contrato de panel del mapa |
| 2 | Academia y recomendaciones adaptativas | Implementado | `adaptive-academy.ts`, `learning-recommendations.ts`, `adaptive-learning-pipeline.ts` | Lectores SQL/RLS del catálogo y del historial |
| 3 | Pasaporte con procedencia verificable | Implementado | `passport-projection.ts` sobre `professional-passport.ts` | Persistencia y exposición |
| 4 | Gemelo digital hipotético | Implementado | `competency-twin.ts`, `competency-twin-cohort.ts` | Exposición |
| 5 | Cobertura y evidencia | Implementado | `competency-coverage.ts`, `evidence-candidates.ts`, `evidence-mapping.ts` | Exposición |
| 6 | Rutas entre posiciones | Implementado | `position-routes.ts` sobre `competencyProfile`, `career-ladder.ts` y `CompetencyCatalogPort` | Lector servidor de perfiles de puesto por organización (cerrado el 27 oct: antes era Parcial) |
| 7 | Planes de desarrollo individual | Implementado | `development-plan-draft.ts` prellena metas válidas para el flujo existente de planes | Exposición en el formulario del gerente (cerrado el 27 oct: antes era Parcial) |
| 8 | Decisiones ↔ aprendizaje ↔ evidencia revisada | Implementado | `decision-signals.ts`, `reviewed-competency-links.ts` | Exposición |
| 9 | Evolución longitudinal | Implementado | `competency-evolution.ts` (serie mensual de niveles canónicos con procedencia) | Lector servidor de evidencia (cerrado el 27 oct: antes Faltaba) |
| 10 | Contratos para paneles | Implementado | `presentation-contracts.ts` (10 salidas indexadas y verificadas) | Versionar las 3 salidas sin tag (cerrado el 27 oct: antes era Parcial) |

## Corporativo (laboratorio)

| # | Punto | Estado | Dónde | Qué falta |
|---|---|---|---|---|
| 1 | Empresas ficticias editables | Implementado + SQL | `company-library.ts`, `detroid_apply_company_action` | Que los escenarios citen un `CompanyReference` (cerrado el 27 oct: antes era Parcial) |
| 2 | Escenarios desde plantillas confiables | Implementado | `editor.ts` (`ApprovedScenarioTemplate`) | Persistencia del catálogo de plantillas |
| 3 | Editor de simulaciones | Implementado (lógica) | `editor.ts` | UI (maestro 4) |
| 4 | Versionado, publicación y auditoría | Implementado + SQL | `versioning.ts`, `detroid_apply_editorial_action` | Revisión DBA (cerrado el 27 oct: antes era Parcial) |
| 5 | Participación por equipos y puestos | Implementado + SQL | `team-simulation.ts`, `role-coverage.ts`, draft SQL | Revisión DBA, concurrencia real |
| 6 | Permisos por organización, rol y equipo | Implementado + SQL | `access.ts`, `lab_may_actor` | Revisión DBA |
| 7 | Evaluación humana de entregables | Implementado + SQL | `evaluation.ts`, RPCs de entrega y revisión | Revisión DBA |
| 8 | Analítica agregada con privacidad | Implementado + SQL | `analytics.ts` (k=5), `detroid_seal_org_analytics` (hechos materializados) | Revisión DBA (cerrado el 27 oct: antes era Parcial) |
| 9 | Recomendaciones formativas por equipo | Implementado + SQL | `team-recommendations.ts` v1/v2, `detroid_sealed_team_reviews` | Revisión DBA |
| 10 | Contratos para dashboards empresariales | Implementado | `enterprise/presentation-contracts.ts` (6 salidas), analítica con `contract` v1 | Versionar las 4 salidas sin tag (cerrado el 27 oct: antes era Parcial) |

## Resumen

- Competencias: 10 implementados.
- Corporativo: 10 implementados (7 con SQL draft).
- Ninguno expuesto a usuarios; ninguno pasó por CI oficial; el SQL sigue en `supabase/drafts`.

## Prioridades sugeridas

1. SQL/RLS del ciclo editorial (corporativo 4): sin él, no hay escenarios publicados persistentes que asignar.
2. Fuente SQL sellada de analítica (corporativo 8): misma técnica que `detroid_sealed_team_reviews`.
3. Índice de contratos de presentación para el maestro 4 (competencias 10, corporativo 10).
4. Rutas entre posiciones conectadas a `career-ladder.ts` (competencias 6).
5. Evolución longitudinal (competencias 9).
6. PR DRAFT hacia `main` para CI, y revisión DBA del draft.
