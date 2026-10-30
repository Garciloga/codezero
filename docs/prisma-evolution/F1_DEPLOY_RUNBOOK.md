# F1 · Runbook de despliegue (motor causal)

Estado: código completo en PR #324, **no desplegado**. Ejecutar en este orden; cada paso es reversible hasta el 4.

1. **Integrar** el PR #324 en la rama de release (sin conflictos con otros frentes en `lib/detroid/engine.ts`: no se modificó).
2. **QA de Supabase**: aplicar `supabase/migrations/20261030200000_prisma_campaign_runs.sql`.
   - Si existe `codezero_private.prisma_campaign_runs` o las funciones, la migración aborta con `PRISMA_CAMPAIGN_SCHEMA_PREEXISTS_RECONCILE_FIRST` (intencional).
   - Verificar: `select public.prisma_campaign_oversight(...)` solo ejecutable por `service_role`.
3. **QA app**: `CODEZERO_PRISMA_CAUSAL=1` (+ gate Detroid existente). Recorrido mínimo:
   - learner: nueva campaña → 5 decisiones (ruta exclusividad) → ve evento del cap. 3; tablero muestra compañeros sin contenido; sin botón Revisar.
   - manager de su cadena: Revisar → lectura + historial; manager ajeno: rechazado.
   - doble clic en Decidir → una sola decisión registrada.
4. **Producción**: aplicar la misma migración; luego `CODEZERO_PRISMA_CAUSAL=1` en Vercel (requiere `CODEZERO_DETROID=1` y `CODEZERO_DETROID_PRODUCTION=1`).
5. **Rollback**: quitar `CODEZERO_PRISMA_CAUSAL` (la ruta y la página responden 404 de inmediato). La tabla queda sin uso; no borrar datos.

Pruebas previas obligatorias en el SHA a desplegar:
```
npm run test:prisma-f1
PRISMA_F1_DISPOSABLE_CONFIRM=1 PRISMA_F1_LOCAL_PG_URL=postgresql://postgres@127.0.0.1:5432/garciloga_prisma_disposable_x npm run test:prisma-f1:db
npx tsc --noEmit
```

Limitación conocida: un manager ve el botón "Revisar" también en filas fuera de su cadena; la BD rechaza la lectura (sin fuga de datos) y la UI muestra un aviso.
