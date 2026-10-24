# Contratos de integración (para módulos 2–30)

1. **Nuevo módulo de contenido**: añadir `module_key` y `kind` a los `check` de `eco_items`/`eco_module_settings` (migración nueva), a `MODULES` en `lib/eco/ecosystem.ts` y a `eco_module_min_plan`. Todo lo demás (versiones, asignación, avance, offline) se hereda.
2. **Visibilidad**: nunca consultar `eco_items` saltando `eco_can_view` desde código de persona; usar `ecoContext` + `ecoItems`.
3. **Avance**: solo vía `eco_record_progress(org, actor, item, status, score, answers, source, op_id)`. Resultados: `IN_PROGRESS`, `COMPLETED`, `ALREADY_COMPLETED`, `SERVER_VALIDATION_REQUIRED`.
4. **Competencias**: `competency_keys text[]` en cada elemento; consumidores futuros (pasaporte, matriz de competencias) deben leer `eco_progress` completado × `competency_keys`. No acredita certificados.
5. **Offline/móvil**: `GET /api/teams/eco/sync?organization_id=` → `{server_time, packages[], remove[]}`; `POST` `{organization_id, ops:[{op_id,item_id,status,score,answers,recorded_at}]}` → `{applied, results[]}`.
6. **Notificaciones**: `notify_in_app` con categorías existentes; no se añaden categorías nuevas.
7. **Auditoría**: toda escritura sensible inserta en `organization_audit_log` con acción `eco_*`.
