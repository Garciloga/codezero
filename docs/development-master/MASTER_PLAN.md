# Garciloga — Plan maestro de desarrollo (14 bloques)

Objetivo: completar los 14 bloques del prompt maestro sobre la arquitectura existente
(Next.js 16, Supabase con RLS, migraciones aditivas), sin QA/pruebas/compilaciones/despliegues
por instrucción del propietario, y sin tocar producción, Stripe Live ni nómina.

Método: cada bloque se audita contra el código existente antes de desarrollar. Gran parte
del alcance ya existe en `main` (ver inventario en TASKS.json); solo se desarrollan brechas reales.

| Bloque | Base existente detectada |
|---|---|
| 1 Prisma árbol de decisiones | `lib/prisma-evolution/narrative/*`, `lib/prisma-engine-v2/*`, `/api/prisma-evolution/season` (start/explore/decide, revisiones, recuperación) |
| 2 Continuidad causal | `lib/prisma-evolution/causal-graph.ts`, `season-analytics.ts`, `causal-graph-view.tsx` |
| 3 Mapa para Team Leaders | `/api/prisma-evolution/team-map`, `team-share`, migraciones `prisma_season_team_shares`, `prisma_v2_team_shares` |
| 4 Gemelo digital | `app/competencies`, `app/mi-evolucion`, `app/radar-profesional` (sin historial mensual persistido) |
| 5 Trayectoria unificada | `app/pasaporte`, `app/mi-carrera`, `app/certificates` |
| 6 Academia inteligente | `course_assignments`, `company_course_publishing`, `lib/position-curricula` |
| 7–8 Móvil | múltiples hojas CSS móviles, `app/mobile/*`, `mobile-tabs.tsx` |
| 9 Pocket / Clásico | `organization_mobile_experience`, `lib/pocket/*`, `pocket-employee-shell.tsx` |
| 10 Turnos rotativos | `app/asistencia/rotaciones`, migraciones de rotación |
| 11 Solicitudes y cobertura | `leave_pto_department_coverage_escalation`, `shift_change_review`, `service360_time_off_availability` |
| 12 Time Off Enterprise | 40+ migraciones `leave_pto_*` (ledger, accrual, expiración, FIFO, cadena de aprobación, delegación, cancelación) |
| 13 Integración operativa | `app/asistencia/*` (presencia, transferencias, cumplimiento) |
| 14 Nara | `lib/usage-guides/*`, `docs/nara/*` |
