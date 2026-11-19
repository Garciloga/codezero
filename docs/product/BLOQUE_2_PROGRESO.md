# Garciloga 360° — Bloque 2: progreso y dependencias

Estado al 2026-11-19. Rama `ccr-3e5be5e2-wh9qeg` (basada en `main` + PR #742 draft). Sin merge, sin deploy, sin SQL remoto, sin Stripe.

Leyenda: **PASS** verificado con evidencia · **NOT RUN** no ejecutado · **PENDIENTE** sin construir.

| # | Módulo / entrega | Estado | Evidencia | Depende de |
|---|---|---|---|---|
| 4.1 | 360° solo por ciclo de grupo (12/21/45/100), mínimo 12 evaluados con seat, créditos incluidos Growth 1/año y Complete 2/año sin doble cobro, roster congelado, reseñas solo a evaluados del grupo | **Hecho (backend)** | `supabase/migrations/20261119120000_perf_360_group_cycle_quota.sql`; SQL en Postgres 16 desechable 22/22 PASS (`tests/sql/run-perf-360-sql.sh`) (`tests/sql/perf-360-quota.test.sql`); unit 22/22 PASS; tsc/build NOT RUN (sin node_modules, bloque sin TS) | #742 (`review_mode`) |
| 4.1b | Cierre del 360° de facto: ciclos no-360 (`custom` heredado con «Permitir evaluación 360°») ya no pueden combinar pares + reportes directos; 90° solo líder, 180° auto + líder | **Hecho** | `20261119130000_perf_review_kinds_by_mode.sql` (lock por ciclo contra carreras); checkbox de `app/desempeno/cycle-form.tsx` reetiquetado. Encabezados «Evaluaciones 360°» de `app/desempeno/page.tsx` siguen genéricos (claves i18n) → ajustar con la UI 4.2 | 4.1 |
| 4.0 | Feedback externo por invitación segura (fundación #742) | SQL aplicado en entorno desechable sin error; RLS cruzado de submissions NOT RUN | migración #742 | — |
| 4.2 | UI de configuración de ciclo 360, selección de roster, consumo de crédito | PENDIENTE | — | 4.1, compositor de navegación, guía Nara `leaders`/`admin` |
| 4.3 | Emisión de créditos desde suscripción Growth/Complete (job interno service role) | PENDIENTE | — | 4.1, entitlements por plan comercial (Core/Workforce/Growth/Complete ↔ claves internas) |
| 4.4 | Consolidación, informes individual/grupal, umbral anti-reidentificación por tipo de evaluador | PENDIENTE | — | 4.1 |
| 1 | Time Off | **Auditado: mayoritariamente implementado.** Existen: 9 categorías (incl. incapacidad IMSS, maternidad/paternidad, sin goce), ledger con devengos/expiración/aniversario MX, medias jornadas y por horas, festivos regionales, cadena 1–3 etapas configurable (`tt_approval_settings.leave_stages`, `NAMED_APPROVER`), delegación temporal de manager, notificaciones in-app, bloqueo configurable de Clock In (`block_clock_in_during_leave`), guía Nara `pedir-vacaciones`. Pendiente: verificación SQL desechable de la cadena completa (requiere esquema `tt_*` amplio) | — | — |
| 2 | Time Tracking | **Auditado: implementado.** Clock In/Out web y Android, turnos, correcciones, horas extra con aprobación 1–3 niveles e inbox, tope semanal configurable con alerta preventiva (80 % por defecto), offline-first con marca provisional y bloqueo por periodo cerrado, Presence Shield GPS + QR temporal con anti-replay y auditoría, radio 50 m por defecto (25–300 m). Añadida a la guía pública la aclaración de que GPS/QR no son infalibles (+1 pregunta Nara). Pendiente: SQL desechable del esquema `tt_*` completo | guía `reglas-de-asistencia-qr-ubicacion-wifi`; tests Nara PASS | 1 |
| 3 | Prisma y Academia ↔ brechas de desempeño | PENDIENTE | — | 4.4 |
| 5 | Screening Background (UI, consentimiento, almacenamiento privado) | Fundación SQL en #742; UI PENDIENTE; venta de servicios **desactivada** | migración #742 | revisión legal MX |
| 6 | Garciloga Talent (brief → shortlist → onboarding 30/60/90) | Auditoría pendiente sobre `lib/talent` | — | 5 |
| 7 | Harkat y Nara (guías por flujo, 1000 preguntas reales) | PENDIENTE; cada pantalla nueva llevará su guía | — | todas las UIs |

## Reglas que el backend ya impone (4.1)
- Un ciclo `review_mode='360'` no puede quedar `open` sin un crédito consumido (`PERF360_REQUIRES_GROUP_CYCLE_CREDIT`), tampoco cambiando un ciclo 90/180 a 360.
- Apertura solo por `perf_360_open_cycle`: 12 ≤ evaluados con seat ≤ capacidad del paquete; >100 exige ciclos múltiples.
- Créditos: solo los crea service role; capacidad atada al paquete; índice único impide más de 1 (Growth) o 2 (Complete) ciclos incluidos por año.
- No existe precio ni cobro por persona o formulario.

## Siguiente entrega propuesta
4.2 + 4.3 (UI y emisión de créditos) con su guía Nara en el mismo PR, o auditar Time Off (Módulo 1) si se prioriza Workforce.
