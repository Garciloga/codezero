# F3 · Inteligencia de competencias y analíticas multinivel

Estado: código completo en rama `feat/prisma-evolution-f3-analytics`, **no desplegado**. Flag `CODEZERO_PRISMA_ANALYTICS=1` (apagado por defecto).

## Auditoría de fuentes reales
| Fuente | Uso en F3 |
|---|---|
| `lib/competency-matrix.ts` (matriz canónica) | Única fuente de niveles. **No se crea una segunda matriz.** |
| `lib/detroid/competency-view.ts` · `canonicalCompetencyView` | Estados de evidencia por competencia. |
| `lib/detroid/competency-evolution.ts` | Series mensuales (cortes "as of") para tendencias y comparaciones. |
| `public.learning_evidence_history` + RLS `training_history_read` | Evidencia; se lee con la **sesión del usuario** (2ª barrera). |
| `codezero_private.organization_access` | Permisos jerárquicos existentes (owner/admin: todos; manager: cadena; supervisor: directos; grants de equipo). |
| `public.learning_development_plans` (+ RLS) | Objetivos y seguimiento. |
| `public.learning_activity_catalog` | Recomendaciones y propuestas formativas reales. |
| `organization_teams` / `organization_team_members` | Equipos y áreas. |
| Intentos Prisma (`attemptService`, `readCampaignProgress`) | Historia, decisiones, riesgo/recuperación: **solo en la vista personal**. |
| `app/analytics` existente | Se mantiene. Su nota "matriz de equipos pendiente de contrato que evite inferencias" es lo que F3 resuelve. |

## Estados de evidencia (siempre distintos)
`no_evidence` (sin evidencia; no implica bajo desempeño) · `pending_review` (evidencia esperando revisión humana) · `observed` (nivel con evidencia sin validación humana) · `validated` (nivel ≥3 con evidencia revisada por manager/admin, regla de la matriz).

## Módulos
- **Individual** `/analytics/prisma`: evolución mensual, comparación 1 y 3 meses, mapa con estados, fortalezas/oportunidades explicadas con evidencia, recomendaciones del catálogo (no asignan), plan y seguimiento, historia narrativa, decisiones y consecuencias, riesgo y recuperación, argumentación revisada. Lo de Prisma se etiqueta siempre como simulación.
- **Team leader** `/analytics/prisma/equipo`: mapa de calor competencia×estado, tendencia de competencias críticas para el trabajo conjunto, comparación entre periodos, crecimiento con evidencia (orden alfabético, nunca ranking), acompañamiento con motivos concretos, propuestas por competencia, objetivos del equipo, estados por persona **solo** de su alcance (sin decisiones Prisma).
- **Administración** `/analytics/prisma/empresa`: mapa de calor unidad×competencia, participación y finalización, cobertura, brechas por área, tendencias, cohortes autorizadas, prioridades, indicadores de inversión y reporte mensual CSV auditado.

## Privacidad
- `MIN_CELL = 5` (misma convención que `competency-twin-cohort`).
- Supresión primaria (1–4) + complementaria por fila; si una sola unidad es pequeña, se suprime también la siguiente más pequeña (evita deducirla del total).
- Población < 5 → sin agregados. Cohortes solo entre unidades liberadas y predefinidas (sin filtros arbitrarios).
- Vista ejecutiva sin nombres ni ids de personas; CSV solo agregados, con protección contra inyección de fórmulas y auditoría en `organization_audit_log`.
- Garantías en cada contrato: `ranksPeople:false`, `employmentDecisions:false`, `simulationIsNotJobPerformance:true`.

## Contrato (para `CONTRACTS.md` al integrar)
- RPC `public.prisma_analytics_scope(actor, org, 'team'|'organization')` → `{role, level, members[{userId,displayName,role,positionKey,teamIds}], teams[]}`. Solo `service_role`. Sin evidencia.
- RPC `public.prisma_analytics_record_export(actor, org, 'YYYY-MM', 'csv')` → uuid de auditoría. Solo owner/admin.
- Proyecciones puras: `individualAnalytics`, `teamAnalytics`, `organizationAnalytics`, `monthlyReportRows`, `toCsv` (`lib/detroid/prisma-analytics.ts`, `contractVersion: 1`).
- Migración `20261031090000_prisma_analytics_scope.sql` — **no aplicada**.

## Verificación
- `npm run test:prisma-f3` — proyecciones, supresión, CSV, render de los 3 dashboards, parámetros.
- `npm run test:prisma-f3:db` — Postgres real desechable: alcance por rol/jerarquía/grant, aislamiento entre organizaciones, membresía/organización inactiva, auditoría de exportación, permisos de roles y RLS de producción como segunda barrera.

- `npm run test:prisma-f3:visual` — Chromium real a 390px (Android) y 1280px (PC), modo claro y oscuro, con los tokens Vivo/Orbit reales: sin desbordamiento horizontal y contraste WCAG AA ≥ 4.5:1 en estados y texto (medido sobre colores computados). Si la versión de Playwright del proyecto no tiene navegador, usar `PRISMA_F3_CHROMIUM=<ruta de chrome>`; `PRISMA_F3_SCREENSHOT_DIR` guarda capturas.

## Pendiente
Aplicar migración en QA; recorrido autenticado con datos reales. El enlace desde `/analytics` ya existe y solo aparece con el flag.
