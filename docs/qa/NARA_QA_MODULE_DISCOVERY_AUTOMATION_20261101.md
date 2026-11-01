# Nara QA — QA automático para módulos y rutas (1 de noviembre de 2026)

**Repositorio:** Garciloga/codezero · **rama:** `feat/nara-qa-master-modular-certification-20261031` · **PR:** #385 DRAFT · **entorno:** Supabase QA `lfbviwinvgcydgcpfezp` y Vercel Preview. Ningún cambio a main ni a producción.

## Qué quedó automatizado
1. `scripts/qa-master-route-inventory.mjs` inspecciona `app/**/page.tsx` en cada build de la Preview QA. Incluye rutas en grupos Next.js y rutas dinámicas; excluye APIs, slots e interceptaciones inapropiadas. Compara con una **línea base explícita** de 220 rutas preexistentes (`qa/baselines/next-routes-20261101.json`) y reporta por separado las rutas nuevas y las nuevas sin plan.
2. `scripts/qa-master-contract-matrix.mjs` descubre automáticamente **todos** los archivos de prueba asociados con los 20 módulos declarados en `lib/qa-master/catalog.mjs`. Ejecuta cada contrato real en un proceso sin credenciales con variables locales ficticias. Produce una evidencia por archivo y módulo (`reports/qa-master/contract-matrix.json`), no solo una lista de nombres. Los fallos se comunican como FAIL; un timeout como BLOCKED. El modo estricto `GARCILOGA_QA_CONTRACTS_STRICT=1` queda disponible cuando se haya revisado la estabilidad.
3. Se invocan en `prebuild` de la rama QA sin intervención del propietario. No ejecutan acciones contra producción. Las nuevas páginas se contabilizarán sin registrarlas manualmente en este inventario, pero sus **pruebas específicas** todavía deben desarrollarse o asignarse.
4. La automatización de seguimiento `Vigilar autonomía Nara QA` (ID `6ae6f37e942c8191a52934dc70043172`) fue actualizada para incluir nuevos módulos, inventario de rutas, regresiones en contratos y desbloqueos Chromium; es solo lectura.

## Evidencia real del commit `82ef345d7a497b6ac790619c09a418af945db46a`
Preview de QA: `dpl_J3zU5rvdTPXDmbpiEZRFUzfiq28o`. Los logs de prebuild reportaron:

```text
NARA_QA_CONTRACT_MATRIX PASS · modules=20 · unit_pass=20 · unit_fail=0 · unit_blocked=0 · distinct_tests=28 · E2E=NOT_CERTIFIED
NARA_QA_ROUTE_DISCOVERY PASS · routes=220 · with_test_plan=29 · needs_qa_review=191 · newly_added=0 · new_without_qa_plan=0
NARA_QA_READINESS BLOCKED · configured=4/7 · blocked=browser-image-config,browser-run-opt-in,temporary-fixture-broker
```

**Interpretación:** los 20 módulos catalogados pasaron sus pruebas de contrato sin conexión real con una sesión de navegador. Hay 191 rutas que carecen de un recorrido expresamente planificado, **no 191 módulos defectuosos**. Las 29 rutas con plan no están certificadas E2E. El resultado de inventario es de la misma versión que la línea base: es normal que muestre cero rutas nuevas.

## Lo que falta para ser realmente autosuficiente
- Publicar y arrancar una imagen **revisada** `nara-qa-browser` en Vercel Container Registry; el tag de prueba anterior dio `404 Image not found`.
- Habilitar y verificar el broker QA de cuatro cuentas efímeras, con credenciales restringidas y limpieza comprobada, y probar Chromium autenticado real. Ambos flags privilegiados siguen en `0`.
- Instrumentar recorridos de negocio stateful y roles/RLS para rutas no cubiertas y nuevos módulos. Los contratos PASS no son una garantía de cobros, facturas, push o Android real.
- Llevar la instrumentación de QA, una vez revisada y certificada, al flujo habitual de todas las PRs y Previews; por ahora el código está en PR #385 DRAFT.
- Registrar evidencia duradera por módulo y decisiones de aprobación sin permitir fusiones o despliegues automáticos de producción.

**Ningún resultado de este documento autoriza despliegue de producción.**
