# Propuestas de integración (requieren revisión; NO aplicadas)

1. **Navegación global**: añadir entrada "Business Intelligence" → `/business/intelligence/{org}` para roles `owner|admin|manager|supervisor`, y "Servicios" → `/business/services/{org}`. Hoy se accede por URL directa y navegación local.
2. **Business Operations (Frente 1)**: implementar `OperationsDataProvider` (`lib/features/business-intelligence/adapters/operations.ts`) y llamar `registerOperationsProvider` desde el módulo de integración. Eventos `handoff.completed` y `operations.task.completed` ya se mapean (`mapForeignEvent`) a métricas de proceso con `source='adapter'`.
3. **Mensajería de eventos**: la tabla `business_intel_events` es un outbox con `check (not dispatched)`. Activar despacho requiere eliminar ese check en una migración revisada.
4. **Nara Operational Intelligence**: registrar un `NaraIntelligencePort` sólo con `approvedBy` y `externalTransfer=false`; las sugerencias requieren aprobación humana.
5. **Academia**: acciones correctivas de Quality podrían crear asignaciones de curso (`academy_assignments`) — pendiente de autorización.
6. **Facturación**: `business_intel_quotes.billing_status` está restringido a `not_billed`. Integrar Stripe requiere migración + revisión explícita.
7. **Scripts npm**: proponer `test:business-intel` en `package.json` (se usa por ahora el workflow propio `.github/workflows/business-intel-check.yml`).
8. **Retención programada**: invocar `business_intel_apply_retention(org)` desde un cron existente.
