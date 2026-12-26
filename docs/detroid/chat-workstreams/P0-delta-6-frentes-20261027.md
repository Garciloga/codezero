# P0 · Auditoría de diffs entre seis frentes · 27 octubre 2026

**Fuente:** GitHub compare (base `fd8be3ca651be71040e143ce688a525cc404cf45` vs cada rama) y referencias HEAD de GitHub consultadas en el corte. Snapshot, no asegura vigencia si alguna rama avanza después.

| Frente | HEAD pin | Archivos distintos de base | Con ruta presente en F6 | Ruta ausente del diff de F6 |
| --- | --- | ---: | ---: | ---: |
| 01-motor | `793c929521108dd3cf44e6ad2239806ce8bc76a6` | 41 | 24 | 17 |
| 02-capitulos | `bb612d358ffd220ae1861c7f7ff9b856b5f17182` | 67 | 63 | 4 |
| 03-competencias | `fca50967e394d98a6d22a59e17344a6093602979` | 21 | 16 | 5 |
| 04-corporativo | `be1e1d6ea60a3fa88322d4114fa5fe99272cc53a` | 33 | 22 | 11 |
| 05-experiencia | `235d6d8484eef8e85d6214f6562b510fc15c0830` | 65 | 43 | 22 |
| 06-integracion | `c887e158fea1507315d1b719d70140f016e52a84` | 176 | — | — |

**Resultado:** entre los frentes 1–5 hay 227 apariciones de rutas en diffs (41 + 67 + 21 + 33 + 65); 168 de ellas aparecen también en el diff del Frente 6 y **59 apariciones de rutas aún no aparecen en F6**. Esto compara *nombres de archivos*, no contenido, semántica ni commits integrados: coincidencia de ruta NO demuestra incorporación correcta. Las rutas ausentes pueden ser deliberadas, obsoletas o dependientes; revisar antes de decidir.

## Diferencias P0 con mayor impacto
- F1 → F6: `lib/detroid/attempt-service.ts`, `lib/detroid/engine.ts`, `lib/detroid/private-read-services.ts`, `lib/detroid/exploration-presentation-service.ts` y pruebas/handoff. **No cherry-pick ciego:** contratos del motor.
- F2 → F6: `lib/detroid/scenarios/editorial-chapters/role-references.ts`, `lib/detroid/scenarios/editorial-role-typecheck.ts`, `tests/detroid-scenarios-batch-13.test.mjs`. Verificar integridad del catálogo y tipado editorial.
- F3 → F6: `lib/detroid/competency-catalog-port.ts`, `lib/detroid/utc-precision.ts` y pruebas. Validar elegibilidad/presición temporal.
- F4 → F6: `lib/detroid/enterprise/audit-timeline.ts`, `role-coverage.ts`, `team-recommendations.ts`, `package.json`, script de DB y SQL **DRAFT**. Revisar RLS y no aplicar migración remota.
- F5 → F6: `app/components/detroid/experience/causal-effect-id.ts`, `journey-input-guards.ts`, `enterprise-public.ts`, `metric-names-public.ts` y pruebas UI; revisar privacidad y contratos motores.

## Trabajo siguiente
1. Congelar SHA de candidato y construir matriz de símbolos/exports y dependencias de estas 59 rutas.
2. Comparar contenido (diff real) de las 168 rutas compartidas, detectar divergencias de contrato.
3. Integrar sólo faltantes requeridos tras revisión de propiedad; resolver choques en rama exclusiva integradora (no main/detroid).
4. Correr gates P0 con evidencia auténtica de SHA: `lib/detroid/p0-integration-gates.ts`, `tests/detroid-p0-integration-gates.test.mjs`.
5. Publicar el reporte de conflictos, decisiones y riesgos; ningún merge/despliegue antes de los requisitos de aprobación.

**Validador P0:** ten tests focales PASS en checkout parcial local de dos archivos; son una verificación aislada, NO una suite del repositorio ni Auth/RLS/Android real. Build/CI de integración y diez gates P0 siguen pendientes. La estimación base 27% de Detroid no se modifica.
