# Garciloga 360° — Bloque 2: progreso y dependencias

Estado al 2026-11-19. Rama `ccr-3e5be5e2-wh9qeg` (basada en `main` + PR #742 draft). Sin merge, sin deploy, sin SQL remoto, sin Stripe.

Leyenda: **PASS** verificado con evidencia · **NOT RUN** no ejecutado · **PENDIENTE** sin construir.

| # | Módulo / entrega | Estado | Evidencia | Depende de |
|---|---|---|---|---|
| 4.1 | 360° solo por ciclo de grupo (12/21/45/100), mínimo 12 evaluados con seat, créditos incluidos Growth 1/año y Complete 2/año sin doble cobro, roster congelado, reseñas solo a evaluados del grupo | **Hecho (backend)** | `supabase/migrations/20261119120000_perf_360_group_cycle_quota.sql`; SQL en Postgres 16 desechable 33/33 PASS (`tests/sql/run-perf-360-sql.sh`) | #742 (`review_mode`) |
| 4.1b | Cierre del 360° de facto: ciclos no-360 (`custom` heredado con «Permitir evaluación 360°») ya no pueden combinar pares + reportes directos; 90° solo líder, 180° auto + líder | **Hecho** | `20261119130000_perf_review_kinds_by_mode.sql` (lock por ciclo contra carreras); checkbox de `app/desempeno/cycle-form.tsx` reetiquetado. Encabezados «Evaluaciones 360°» de `app/desempeno/page.tsx` siguen genéricos (claves i18n) → ajustar con la UI 4.2 | 4.1 |
| 4.0 | Feedback externo por invitación segura (fundación #742) | SQL aplicado en entorno desechable sin error; RLS cruzado de submissions NOT RUN | migración #742 | — |
| 4.2 | UI de ciclo 360: borrador, selección de grupo (solo con seat), apertura consumiendo un ciclo disponible; enlace desde `/desempeno` para admins | **Hecho, tras flag** (`GARCILOGA_PERFORMANCE_REVIEWS`, 404 en producción) | `app/desempeno/360/*`, RPC `20261119140000_perf_360_admin_screen_rpcs.sql`; tsc PASS; guía redactada en `docs/nara/drafts/ciclos-360-equipo.md` para publicar al activar el flag (ruta cubierta por la exención de `desempeno`). No hay botón de compra: sin Stripe | 4.1 |
| 4.3 | Emisión de ciclos 360° incluidos | **Hecho (función interna)** | `20261119150000_perf_360_included_credit_issuance.sql`: solo service role, idempotente, no emite con <12 personas con licencia, paquete según plantilla licenciada. Mapeo: bundle `complete` → 2/año, `people_growth` → 1/año, resto 0. Pendiente: invocarla desde el job de licencias al confirmarse un pago (no se tocaron tablas de cobro vivo) | 4.1 |
| 4.4 | Consolidación con protección contra reidentificación | **Hecho** | `20261119160000_perf_360_reidentification_guards.sql`: agregado de pares/reportes con ≥3 respuestas (antes 2: un evaluador podía restar su nota); en 360° el agregado y su conteo se ocultan hasta cerrar el ciclo (evita deducir la última respuesta comparando antes/después); informe de grupo solo admin, ciclo cerrado, competencias con ≥5 evaluados, visible en `/desempeno/360`. Textos de privacidad actualizados en es/en/pt/fr. Pendiente: comparación histórica entre ciclos y vínculo a planes de desarrollo | 4.1 |
| 1 | Time Off | **Auditado: mayoritariamente implementado.** Existen: 9 categorías (incl. incapacidad IMSS, maternidad/paternidad, sin goce), ledger con devengos/expiración/aniversario MX, medias jornadas y por horas, festivos regionales, cadena 1–3 etapas configurable (`tt_approval_settings.leave_stages`, `NAMED_APPROVER`), delegación temporal de manager, notificaciones in-app, bloqueo configurable de Clock In (`block_clock_in_during_leave`), guía Nara `pedir-vacaciones`. Pendiente: verificación SQL desechable de la cadena completa (requiere esquema `tt_*` amplio) | — | — |
| 2 | Time Tracking | **Auditado: implementado.** Clock In/Out web y Android, turnos, correcciones, horas extra con aprobación 1–3 niveles e inbox, tope semanal configurable con alerta preventiva (80 % por defecto), offline-first con marca provisional y bloqueo por periodo cerrado, Presence Shield GPS + QR temporal con anti-replay y auditoría, radio 50 m por defecto (25–300 m). Añadida a la guía pública la aclaración de que GPS/QR no son infalibles (+1 pregunta Nara). Pendiente: SQL desechable del esquema `tt_*` completo | guía `reglas-de-asistencia-qr-ubicacion-wifi`; tests Nara PASS | 1 |
| 3 | Prisma y Academia ↔ brechas de desempeño | PENDIENTE | — | 4.4 |
| 5 | Screening Background (UI, consentimiento, almacenamiento privado) | Fundación SQL en #742; UI PENDIENTE; venta de servicios **desactivada** | migración #742 | revisión legal MX |
| 6 | Garciloga Talent | **Auditado: implementado como servicio.** Brief/solicitudes, shortlists, entrevistas y scorecards on-demand, consentimiento verificado y revocación en cascada, pagos Stripe solo en modo test separados de live, Onboarding/Outcomes 30/60/90 cotizados aparte (no incluidos en SaaS), sin promesas de búsqueda gratis en textos públicos. Pendiente: conexión autorizada con Screening (requiere UI del Módulo 5) | `lib/talent/*`, 21 migraciones `talent_*` | 5 |
| 7 | Harkat y Nara (guías por flujo, 1000 preguntas reales) | PENDIENTE; cada pantalla nueva llevará su guía | — | todas las UIs |

## Reglas que el backend ya impone (4.1)
- Un ciclo `review_mode='360'` no puede quedar `open` sin un crédito consumido (`PERF360_REQUIRES_GROUP_CYCLE_CREDIT`), tampoco cambiando un ciclo 90/180 a 360.
- Apertura solo por `perf_360_open_cycle`: 12 ≤ evaluados con seat ≤ capacidad del paquete; >100 exige ciclos múltiples.
- Créditos: solo los crea service role; capacidad atada al paquete; índice único impide más de 1 (Growth) o 2 (Complete) ciclos incluidos por año.
- No existe precio ni cobro por persona o formulario.

## Verificación transversal (último commit)
- `npm test`: 39 fallos, **idénticos a `origin/main`** (0 nuevos). Para lograrlo: tablas nuevas de #742 y 4.1 clasificadas en `lib/data-contract.ts`; conteos/hashes de FAQ actualizados; modelo Nara `ranker-v1` reentrenado offline con el script oficial (27/27 tests neurales, `productionApproved:false`).
- `tsc --noEmit`: PASS (commit 4.4). `next build` en 4.4: compila y genera todas las rutas (incluye `ƒ /desempeno/360`) y salía con código 1 por `SecurityFatalError` (Next.js 16.4.3, GHSA-mfr8-8qww-v76h y GHSA-vc7v-qv4w-wrv8). Actualizado a 16.4.6: build PASS (código 0), `npm audit` sin vulnerabilidad en `next`, tsc PASS, `npm test` sin fallos nuevos. En 4.2 el build salió con 0 (incluye `ƒ /desempeno/360`; secciones de localización generadas con `scripts/localization-sections.mjs` como en `prebuild`). `npm run test:performance`: 5/5 PASS.

## Decisión de mapeo (delegada por el owner el 2026-11-19)
El catálogo vivo no tiene Core/Workforce/Growth/Complete (eso es la propuesta 19/29/45/59, aún sin código). Se mapean los bundles vivos:
- **Garciloga Complete** (`complete`) → 2 ciclos 360°/año: mismo nombre y alcance total.
- **People & Growth** (`people_growth`) → 1 ciclo/año: Prisma + desarrollo, lo más cercano al «Growth» propuesto.
- Essential, base Growth (nivel de aprendizaje; coincidencia de nombre), Enterprise Base, Workforce, Business 360 y planes legacy → 0, para no regalar funciones avanzadas.
Cuando la propuesta nueva tenga SKUs, añadir sus claves a la función y a `REVIEW_360_INCLUDED_BY_LIVE_BUNDLE`.

## Siguiente entrega propuesta
4.4 consolidación de resultados con umbral anti-reidentificación, o UI de Screening (Módulo 5).
