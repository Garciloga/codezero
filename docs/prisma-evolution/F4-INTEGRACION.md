# Prisma Evolution · Frente 4 — Integración y certificación técnica

Issue maestro: Garciloga/codezero#321 · Rama: `feat/prisma-evolution-f4-integracion` · Fecha: 2026-10-30

## 1. Bases integradas (SHA)

| Pieza | Origen | SHA |
|---|---|---|
| Base de producción | `origin/main` | `3cbde214` |
| F1 · Motor causal | ya en `main` (`lib/detroid/engine.ts`, `causal-*.ts`); no existe rama `f1` separada | `3cbde214` |
| F2 · Narrativa (12 temporadas, 36 capítulos) | `feat/prisma-evolution-f2-narrativa` | `549265f7` |
| F3 · Analytics por rol | `feat/prisma-evolution-f3-analytics` | `a3396cc3` |

Ambas fusiones (`--no-ff`) fueron **limpias, sin conflictos**. Nada de F1/F2/F3 se reescribió; F4 sólo añade.

## 2. Contratos establecidos

- **Motor (F1) ← Narrativa (F2):** F2 compila cada capítulo a un `Scenario` puro del motor; el estado mundial (`flags`, `hooks`, relaciones) se pliega sólo desde `State` reproducido (`foldWorld`). El motor no se modifica.
- **Narrativa → Grafo causal (F4, nuevo):** `lib/prisma-evolution/causal-graph.ts` proyecta un intento reproducido en nodos (decisiones ya tomadas) y aristas `sequence` / `carry`. Una arista `carry` une la decisión que plantó un flag/hook con la decisión posterior cuya disponibilidad dependió de él (`when`, `nextWhen`). `crossChapter` marca consecuencias entre capítulos.
- **Política anti-spoiler:** el grafo no expone nodos no visitados, reglas, deltas, métricas ni resúmenes de futuros; sólo `pendingByMonth: {month,count}`.
- **API:** `GET /api/prisma-evolution/season?id=…&view=graph` (mismo flag `CODEZERO_PRISMA_SEASONS`, sesión, rate-limit y verificación de propietario que la vista existente; parámetros estrictos).
- **Analytics (F3):** se integran sin cambios; leen evidencia con RLS de la sesión y alcance `prisma_analytics_scope` reutilizando `organization_access`. Las temporadas F2 aún **no** alimentan los dashboards F3 (ver riesgos).

## 3. Funcionalidades integradas

- 12 temporadas / 36 capítulos jugables con roles empleado/TL/admin, reflexión, revisión semestral y anual (F2).
- Exploración de rol de solo lectura (F2) y registro de versiones retiradas para replay histórico (F2).
- Dashboards individual, equipo y organización + exportación auditada (F3).
- **Nuevo F4:** grafo causal interactivo en `/detroid/temporadas`:
  - carga progresiva por bloques de 3 meses ("Cargar meses anteriores") + `graphWindow` para ventanas acotadas;
  - zoom (reutiliza `clampTreeZoom`), desplazamiento táctil, minimapa clicable (oculto en móvil);
  - agrupación visual por mes y etapa (capítulo);
  - aristas de consecuencia diferenciadas y resaltadas con animación al seleccionar; marcador de causa fuera de ventana;
  - panel "Esta situación existe por / Esta decisión influyó en";
  - nodos accesibles por teclado (`role=button`, `aria-pressed`, Enter/Espacio), objetivos ≥44 px, `prefers-reduced-motion`, modo oscuro (`prefers-color-scheme` y `data-theme`).
- **Nuevo F4:** migración versionada `20261031080000_prisma_season_attempts.sql` (promovida del borrador F2, idempotente porque ya se aplicó en producción) + rollback `supabase/rollbacks/…down.sql` + verificación real `scripts/prisma-season-db-check.mjs`.

## 4. Reporte PASS / FAIL / BLOCKED (SHA de la evidencia en el PR)

| # | Prueba | Resultado | Evidencia |
|---|---|---|---|
| 1 | TypeScript `tsc --noEmit` | **PASS** | exit 0 |
| 1b | `next build` (Turbopack) | **PASS** | exit 0; rutas `/detroid/temporadas`, `/api/prisma-evolution/season`, `/analytics/prisma/*` compiladas (requiere `node scripts/localization-sections.mjs`, igual que `prebuild`) |
| 2 | Suite unitaria/integración completa | **PASS sin regresiones** | integrado: 3846 tests, 3806 pass, 36 fail, 4 skip · `origin/main`: 3774 tests, 42 fail. Las 36 fallas existen en `main` (Stripe/descuentos, i18n, inventario de capítulos, Android shell); 0 nuevas. F2 corrige 6 de main. |
| 2b | `tests/prisma-evolution-f4-integration.test.mjs` | **PASS 9/9** | consecuencia entre capítulos (≥2 meses lógicos), rutas alternativas distintas, replay idéntico, anti-spoiler, sólo propietario, rendimiento, UI |
| 3 | Concurrencia PostgreSQL (temporadas) | **PASS** | 12 sesiones paralelas con la misma revisión → exactamente 1 aplica (PG 16 local desechable) |
| 4 | Multiempresa y RLS (analytics F3) | **PASS 25/25** | `scripts/prisma-analytics-db-check.mjs` en PG 16 desechable |
| 4b | RLS/privilegios temporadas | **PASS 20/20** | `scripts/prisma-season-db-check.mjs`: anon/authenticated sin acceso, dueño, spoofing, FK, idempotencia, rollback y re-aplicación |
| 5 | Autorización Owner/Admin/TL/Staff/Outsider | **PASS (BD)** / **BLOCKED (E2E)** | cubierto por los 25 checks F3 en Postgres; E2E autenticado requiere usuarios QA y flag activo |
| 6 | Reconstrucción histórica | **PASS** | replay doble idéntico + versiones retiradas (tests F2) |
| 7 | Consecuencias diferidas | **PASS** | aristas `carry` de mes 3 → mes 6 verificadas |
| 8 | Métricas mensuales | **PASS (unitario)** | `tests/prisma-analytics.test.mjs`; sin datos reales autorizados en este entorno |
| 9 | Navegación PC/Android en navegador | **BLOCKED** | ruta tras login + `CODEZERO_PRISMA_SEASONS=1`; sin credenciales QA en este contenedor. Contrato CSS/ARIA verificado estáticamente |
| 10 | Rendimiento grafos extensos | **PASS (lógica)** | 50 proyecciones del arco completo + ventana sobre ~3000 nodos < 2 s; render limitado a la ventana de meses |
| 11 | Accesibilidad y contraste | **PARCIAL** | teclado, ARIA, 44 px, reduced-motion verificados; contraste del morado `#7a3ff2` sobre blanco ≈ 5.6:1 (AA), sin auditoría axe en navegador |
| 12 | Compatibilidad de planes | **PASS** | sin cambios en entitlements, Stripe ni `chapter-runtime`; 24 capítulos originales intactos |
| 13 | Migraciones, rollback, liberación gradual | **PASS** | migraciones versionadas, rollback probado, feature flag `CODEZERO_PRISMA_SEASONS` apagado por defecto |

## 5. Riesgos residuales

1. **Deriva de esquema:** F2 aplicó el borrador en producción fuera de `supabase/migrations`. La migración versionada F4 es idempotente para reconciliarlo; confirmar en producción con `list_migrations` antes de registrarla.
2. **Resuelto (puente F2→F3):** el dashboard individual muestra las temporadas propias (decisiones, riesgo/recuperación, mes actual, consecuencias entre capítulos) vía `prisma_season_attempts_for_owner` (migración `20261031100000`). Es simulación: no crea evidencia de competencia y equipo/admin no lo leen. Pendiente: competencias validadas por revisión humana a partir de temporadas.
3. 36 fallas preexistentes en `main` (incluye pruebas de Stripe) bloquean un CI verde; no son de Prisma.
4. Sin E2E autenticado PC/Android ni auditoría axe en navegador.
5. El grafo resalta dependencias declaradas por autoría (`when`/`nextWhen`); efectos numéricos diferidos (`later`) no se dibujan como aristas para no revelar métricas.

## 6. Checklist de producción (no ejecutado — requiere orden)

- [ ] Revisar y aprobar este PR de revisión.
- [ ] `list_migrations` en producción; registrar `20261031080000` (idempotente) y aplicar `20261031090000` (F3) en QA → prod.
- [ ] Ejecutar `test:prisma-f4:db` y `test:prisma-f3:db` en QA desechable.
- [ ] E2E autenticado Owner/Admin/TL/Staff/Outsider en PC y Android.
- [ ] Activar `CODEZERO_PRISMA_SEASONS=1` sólo para organización piloto; monitorear errores 5xx y latencia de `view=graph`.
- [ ] Plan de reversión: apagar el flag (no requiere rollback SQL).
- [ ] Sin cambios a Stripe; sin despliegue a producción hasta orden explícita.

## 7. Progreso consolidado de la iniciativa #321

Medido sobre los 22 entregables listados en las fases A–D del issue (cada uno = 1/22):

- Antes de F4: 12/22 completos (F1 en main; F2: contratos, validadores, pruebas narrativas, 12 hitos, retrospectivas; F3: 3 dashboards, permisos/celdas mínimas) ≈ **55 %**.
- F4 añade: visor de grafo por capas con minimapa (B), Postgres desechable con concurrencia y rollback (D), QA de RLS por rol en BD (D), activación gradual con flag y reversión documentada (D) → 16/22 ≈ **73 %**.
- **Incremento: +18 %.** Pendiente: E2E PC/Android, accesibilidad en navegador, aprobación editorial/analítica final, puente temporadas→evidencia, matriz editorial ampliada, liberación.

## 8. Puente temporadas → Analytics (iteración 2)

- `lib/prisma-evolution/season-analytics.ts` + `service.analytics()`; lectura en `readIndividualAnalytics` (sólo propietario, con flag).
- Migración `20261031100000_prisma_season_attempts_owner_list.sql` + rollback; Postgres desechable **26/26 PASS** (lista propia, ajena vacía, anon/authenticated denegados).
- Suite: 3848 tests, 36 fallas idénticas a `main`, 0 regresiones · `tsc` y `next build` PASS.
- Progreso #321: 73 % → **77 % (+4 %)**.

## 9. Despliegue a producción (2026-10-30, por orden del propietario)

- Supabase `garciloga-qa` → luego producción `codezero`: aplicadas `prisma_analytics_scope` (F3) y `prisma_season_attempts_owner_list` (F4). La tabla de temporadas ya existía en ambos (`20261030072041`), por lo que `20261031080000` no se reaplicó. Privilegios verificados: sólo `service_role` ejecuta las 4 funciones Prisma.
- Vercel Production: `CODEZERO_PRISMA_SEASONS=1`, `CODEZERO_PRISMA_ANALYTICS=1` (Detroid ya activo).
- `main` → `a422a1cd` (merge sin cambios adicionales sobre lo certificado). `vercel.json` desactiva el despliegue por Git: se lanzó manualmente `dpl_EzyZ7jNAv3eLAwWkdSpnaGKeKvtn` → READY, alias de producción asignados, 0 errores de runtime en los primeros 15 min.
- **Reversión:** poner ambos flags en `0` y redeploy, o promover el deployment anterior `dpl_5bx3AX2RGLefYq7o5URZMEiTyG5i` (main@3cbde214). Las funciones SQL nuevas son sólo lectura/auditoría y no requieren rollback.
