# Evaluación de Desempeño y Planes de Carrera · `PERF_REVIEWS_CAREER_PLANS`

> Invento incubado en la **Fábrica de Willy** (PR #423). Estado: **IN_DEVELOPMENT**. No fusionar a `main`, no aplicar en producción.
> Registrado el 4 nov 2026 por orden del propietario: «ponlo en la Fábrica de Willy».

## 1. Encargo original (propietario)

Construir el módulo de "Evaluación de Desempeño y Planes de Carrera" integrado de forma nativa con la base actual:

1. **Base de datos (Supabase):** tablas para Periodos de Evaluación, Evaluaciones (360° / Autoevaluación), Resultados por Competencia y Planes de Desarrollo (OKRs), con llaves foráneas a las tablas de roles/competencias existentes y RLS: el empleado ve solo lo suyo, el líder ve a su equipo.
2. **Backend (Server Actions TS):** a) iniciar evaluación cargando las competencias exactas del rol; b) guardar resultados; c) calcular el Skills Gap (nivel actual vs. requerido).
3. **Frontend (React):** rutas en App Router, formulario dinámico 1–5 por competencia, dashboard de Skills Gap con radar o barras comparativas. *(El encargo llegó cortado después de este punto; si había más componentes, agregarlos aquí.)*

## 2. Hallazgos del esquema (proyecto `codezero`, revisado en solo lectura)

| Concepto | Dónde vive hoy |
|---|---|
| Catálogo de competencias | **No hay tabla propia.** Son las 10 claves de `learning_job_profiles.expected` (communication, collaboration, data, deescalation, diagnosis, documentation, negotiation, planning, prioritization, technical). |
| Nivel requerido por puesto | `learning_job_profiles.expected` (escala 1–3) + `weights` (low/medium/high). PK `(position_key, version)`. 17 puestos. |
| Puesto de la persona | `organization_memberships.learning_position_key`, con respaldo en `profiles.learning_position_key`. |
| Jerarquía y permisos | `codezero_private.organization_access(viewer_id, target_id, can_manage)` y `organization_memberships.reports_to`. |
| Equipos | `organization_teams` / `organization_team_members`. |
| Patrón de seguridad | Lectura por RLS; escritura **solo por RPC SECURITY DEFINER**; políticas restrictivas `scheduled_departure_cutoff` y `account_not_archived`. |
| Planes existentes | `learning_development_plans` (1–3 metas jsonb). El módulo nuevo **no la reemplaza**; `perf_development_plans` es más estructurado (OKR). Decidir después si se unifican. |

## 3. Archivos en esta rama

```
supabase/migrations/20261104090000_perf_reviews_career_plans.sql   ← tablas, RLS, RPCs
lib/perf/types.ts                                                  ← tipos
lib/perf/competencies.ts                                           ← etiquetas ES, escala 1–5
app/desempeno/actions.ts                                           ← Server Actions
app/desempeno/page.tsx                                             ← inicio del módulo
app/desempeno/start-review-button.tsx
app/desempeno/evaluacion/[reviewId]/page.tsx                       ← formulario
app/desempeno/brechas/[cycleId]/[userId]/page.tsx                  ← Skills Gap
app/desempeno/planes/[userId]/page.tsx                             ← plan de desarrollo
app/desempeno/planes/[userId]/nuevo/page.tsx                       ← editor OKR
app/desempeno/_components/ReviewForm.tsx
app/desempeno/_components/SkillsGapDashboard.tsx                   ← radar SVG sin dependencias + barras
app/desempeno/_components/PlanEditor.tsx
app/desempeno/desempeno.module.css                                 ← estilos (Orbit X)
```

## 4. Modelo de datos

- `perf_review_cycles` — periodo (draft → open → closed), `includes_peers` para 360°.
- `perf_reviews` — una por (ciclo, evaluado, evaluador). `kind`: self / manager / peer / direct_report. Guarda "foto" de `position_key` + `profile_version`.
- `perf_review_scores` — una fila por competencia, con `required_level` y `weight` congelados al iniciar.
- `perf_development_plans` — objetivo (OKR), opcionalmente ligado a un ciclo y a un puesto meta.
- `perf_plan_key_results` — 1 a 5 resultados clave medibles (inicio, meta, actual, unidad).

### RLS
- Ciclos: cualquier miembro activo de la organización.
- Evaluaciones: el evaluador ve las suyas; el líder (`can_manage`) ve las de su equipo; el evaluado ve la de su líder **ya enviada**.
- **Anonimato 360°:** el evaluado nunca ve evaluaciones de pares individuales; solo el promedio en el Skills Gap y solo si hay ≥ 2.
- Planes: dueño + su líder.
- Sin INSERT/UPDATE/DELETE directos: todo pasa por RPC.

### RPCs
| RPC | Qué hace |
|---|---|
| `perf_upsert_cycle` | Crea/edita ciclo (solo owner/admin). |
| `perf_start_review(cycle, subject, kind)` | Valida reglas por tipo, carga las competencias exactas del puesto. Idempotente. |
| `perf_save_review(review, scores, comment, submit)` | Guarda borrador o envía (exige todas calificadas). Bloqueado si el ciclo cerró. |
| `perf_skills_gap(cycle, subject)` | Devuelve por competencia: requerido, auto, líder, 360°, actual ponderado y brecha. |
| `perf_upsert_plan(...)` | Crea/edita plan con 1–5 resultados clave. |

## 5. Decisiones tomadas (revisables)

1. **Escala:** perfiles 1–3 → evaluación 1–5 con conversión lineal 1→1, 2→3, 3→5 (`perf_required_level`).
2. **Nivel actual ponderado:** líder 50 % · auto 20 % · 360° 30 %; si falta una fuente se reparte el peso.
3. **Reglas 360°:** par = mismo equipo; ascendente = quien le reporta.
4. **Ubicación de rutas:** `app/desempeno` (el repo no usa grupos `(app)`); imports relativos y `createServerSupabase` como el resto del repo; sin zod (no es dependencia).

## 6. Bloqueos y pendientes (no marcar avance sin evidencia)

- [x] ~~Bloqueo de estilos~~ — **Resuelto (4 nov 2026, opción B del propietario):** se quitó Tailwind y todo el módulo usa `app/desempeno/desempeno.module.css` con los tokens Orbit X/Vivo (`--user-*`, `--vivo-*`, `--ox-*`), el mismo patrón de `suite-desarrollo`. Pendiente: revisión visual en navegador (claro/oscuro, móvil).
- [ ] Migración **no aplicada** en ningún entorno. El primer intento en `garciloga-qa` se canceló sin ejecutar. Requiere autorización explícita (regla: sin SQL remoto en QA compartida sin firma).
- [ ] Generar tipos (`supabase gen types`) después de aplicar, y quitar los casts `as`.
- [ ] Integrar en la navegación y en el control de módulos/add-ons (`has_module_access`) si será módulo de pago.
- [ ] Localización EN (el resto del repo usa `localeContext`); hoy solo ES.
- [ ] Revisar las convenciones de Next 16 (`node_modules/next/dist/docs/`) — `params` como Promise ya está aplicado.
- [ ] Decidir convivencia con `learning_development_plans` y `suite_career_targets`.

## 7. Cómo probar en QA (cuando se autorice)

1. Aplicar la migración en `garciloga-qa` (`lfbviwinvgcydgcpfezp`).
2. Con un owner/admin: `select perf_upsert_cycle(<org>, 'Q4 2026', '2026-11-01', '2026-12-15', true, 'open');`
3. Cada miembro: autoevaluación desde `/desempeno` → enviar.
4. Líder: "Iniciar evaluación" sobre cada reporte → enviar.
5. Dos pares del mismo equipo evalúan a una persona → confirmar que el evaluado ve el promedio 360° pero no las evaluaciones individuales.
6. Abrir `/desempeno/brechas/<ciclo>/<usuario>` como evaluado, como líder y como un tercero (debe fallar).
7. Crear un plan desde la brecha y verificar que el líder lo ve y otro empleado no.
8. Limpieza: borrar el ciclo de prueba (cascada).

## 8. Criterios de salida de la Fábrica

Migración aplicada y verificada en QA · pruebas de RLS por rol (empleado, líder, par, tercero, otra organización) · recorrido E2E real en navegador · estilos resueltos · tipos generados · luego **extraer solo este módulo a un PR independiente** para aprobación.
