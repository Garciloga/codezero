> Estado histórico del ciclo 8. La conciliación posterior se registra en [integración de Zona](../zona-20261024/CHECKPOINT.md); sus 44 conflictos ya están resueltos en el candidato. La aceptación de producción permanece pendiente.

# Conciliación local con Zona #76

Origen inspeccionado `508a6dea0ced4446c9ceaeeedf0ed6466a3cd444`; destino `c88bb9eae10de97f305686fafb8069895510ca9a`. PR #76 OPEN/DRAFT y no fusionable al consultar GitHub. PR #220 fusionado según revisión anterior; main #231 ya incorporado. Fetch actual: main no contiene commits pendientes respecto de la rama de trabajo.

Comparación: 425 commits exclusivos del origen y 494 del destino. **44 archivos en conflicto.** El árbol sintético de merge-tree no se ha incorporado a una rama ni constituye un candidato compilable.

No elegir automáticamente ours/theirs: se perderían controles o trabajos distintos. El inventario es reproducible con `node scripts/qa/garciloga-integration-inventory.mjs`. El script solo escribe objetos Git y un reporte local; no cambia refs, índice, checkout ni remotos.

| Área | Archivos | Revisión necesaria |
|---|---:|---|
| shared | 21 | Conciliar navegación, banderas, dependencias, sitio público y estilos sin perder permisos. |
| support | 5 | Conciliar evidencia privada, idempotencia, categorías y RPC/RLS antes de tocar endpoints. |
| analytics | 6 | Deduplicar fuente real/proyecciones y verificar límites por organización. |
| translations | 12 | Regenerar catálogos desde fuentes combinadas; preservar idiomas y presupuestos. |

## Archivos que requieren resolución

| Archivo | Estado |
|---|---|
| `.env.example` | Pendiente de conciliación |
| `app/(public)/page.tsx` | Pendiente de conciliación |
| `app/(public)/pricing/page.tsx` | Pendiente de conciliación |
| `app/(public)/programas/[position]/page.tsx` | Pendiente de conciliación |
| `app/(public)/programas/page.tsx` | Pendiente de conciliación |
| `app/admin/page.tsx` | Pendiente de conciliación |
| `app/api/admin/support/tickets/update/route.ts` | Pendiente de conciliación |
| `app/api/support/tickets/[id]/evidence/route.ts` | Pendiente de conciliación |
| `app/api/support/tickets/route.ts` | Pendiente de conciliación |
| `app/bi/[organizationId]/bi-dashboard.module.css` | Pendiente de conciliación |
| `app/bi/[organizationId]/bi-dashboard.tsx` | Pendiente de conciliación |
| `app/components/public-footer.tsx` | Pendiente de conciliación |
| `app/garciloga-pulido-20261021.css` | Pendiente de conciliación |
| `app/globals.css` | Pendiente de conciliación |
| `app/internal/page.tsx` | Pendiente de conciliación |
| `app/layout.tsx` | Pendiente de conciliación |
| `app/manifest.ts` | Pendiente de conciliación |
| `app/notifications/page.tsx` | Pendiente de conciliación |
| `app/teams/[organizationId]/[section]/page.tsx` | Pendiente de conciliación |
| `docs/business-intelligence/checkpoint.md` | Pendiente de conciliación |
| `docs/localization-section-sizes.json` | Pendiente de conciliación |
| `lib/business-intelligence/query.mjs` | Pendiente de conciliación |
| `lib/localization/en-client-extension.json` | Pendiente de conciliación |
| `lib/localization/en-server.json` | Pendiente de conciliación |
| `lib/localization/fr-client-extension.json` | Pendiente de conciliación |
| `lib/localization/fr-server.json` | Pendiente de conciliación |
| `lib/localization/internal-en.json` | Pendiente de conciliación |
| `lib/localization/internal-es.json` | Pendiente de conciliación |
| `lib/localization/internal-fr.json` | Pendiente de conciliación |
| `lib/localization/internal-pt.json` | Pendiente de conciliación |
| `lib/localization/pt-client-extension.json` | Pendiente de conciliación |
| `lib/localization/pt-server.json` | Pendiente de conciliación |
| `lib/localization/source-server.json` | Pendiente de conciliación |
| `lib/notifications-server.ts` | Pendiente de conciliación |
| `package.json` | Pendiente de conciliación |
| `public/experience-center/index.html` | Pendiente de conciliación |
| `supabase/migrations/20261015120000_support_ticket_module_evidence.sql` | Pendiente de conciliación |
| `tests/brand-polish.test.mjs` | Pendiente de conciliación |
| `tests/business-intelligence-comparison-ui.test.mjs` | Pendiente de conciliación |
| `tests/business-intelligence-export-load.test.mjs` | Pendiente de conciliación |
| `tests/experience-center-static.test.mjs` | Pendiente de conciliación |
| `tests/support-evidence-runtime.test.mjs` | Pendiente de conciliación |
| `tests/tactile-system.test.mjs` | Pendiente de conciliación |
| `vercel.json` | Pendiente de conciliación |

## Puertas restantes

1. Conciliar en un checkout local aislado, comparar las implementaciones y ejecutar sus pruebas; no resolver facturación/permisos por mera similitud visual.
2. Compilar y validar la combinación exacta, con scripts SQL de aislamiento y regresiones HTTP.
3. Preview con sesión y configuración QA autorizadas, sin activar producción, correos reales ni Stripe Live.
4. Dispositivos/asistencia y aprobación posterior para merge/despliegue.

El estado NO-GO de integración se mantiene. GitHub Actions opcional no se cuenta como bloqueo obligatorio.
