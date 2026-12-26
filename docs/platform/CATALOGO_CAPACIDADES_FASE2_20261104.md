# Fase 2 — Catálogo de capacidades y lectura empresarial (2026-11-04)

## Alcance
Desarrollo acumulativo sobre `feat/suites-navigation-unificada-20261104` (PR #573). Este PR añade un catálogo de funciones estable `lib/feature-catalog.ts`, una proyección de derechos para lectura `lib/feature-access-view.ts` y una vista `/teams/[organizationId]/capabilities`.

El código organiza las funciones por **suite / módulo / capacidad** con `feature.id` no dependiente de la URL. Referencias de ruta, dependencia y fuente de cobro son **metadatos**, no verificaciones de runtime ni habilitaciones de producción.

## Semántica explícita
- `route_mapped` = existe ruta de referencia en el proyecto; no garantiza despliegue, funcionamiento, pruebas o derecho de acceso.
- `planned` = capacidad propuesta, no habilitada ni vendible; Time Off y documentos empresariales requieren auditoría completa antes de cambiar de estado.
- `entitlementKey` = **solo** si ya existe una clave de entitlement verificada; de momento el módulo empresarial Time Tracking usa `time_tracking`.
- `billingOwner` = vía de facturación **existente o pendiente**; nunca implica inclusión automática, importe ni autorización.
- `companyFeatureState()` evalúa exclusivamente los registros RLS `organization_module_entitlements` y los asientos del usuario, sin modificar datos. `right_registered` significa **registro de un derecho**, no que la ruta de aplicación sea funcional ni que el rol haya pasado el guard.
- Los accesos históricos de `organization_addons`, `account_addons`, planes individuales y Talent mantienen sus sistemas independientes. No etiquetar como «sin contrato» un ítem que el catálogo nuevo aún no ha conciliado.
- Errores de BD o ausencia de tablas comerciales => **verificación no disponible**, sin asumir falta de pago.
- La empresa interna de Garciloga se reconoce por su identificador verificado, pero **no** se proclaman todos los módulos operativos o accesibles por esa excepción.
- Talent es headhunting operado por Garciloga; no es una bolsa de empleo ni una licencia automática del resto de suites.
- Harkat, finanzas internas, QA y Nara Copilot no aparecen como capacidades para empresas.

## Aislamiento y control
La ruta empresarial llama a `companyContext(organizationId)`; sin membresía activa devuelve 404. La consulta a tablas comerciales se realiza exclusivamente con `ctx.supabase` de la sesión del actor, filtrada por `organization_id`, y los asientos por el propio `user_id`. No usa `service_role`, no ejecuta compras y no cambia permisos. Enrutamiento, API, RPC y RLS siguen siendo responsables de autorizar cada operación.

## Criterios de aceptación de esta fase
1. IDs de capacidad únicos, propietarios de las ocho suites y dependencias válidas.
2. Rutas de menú hacia el catálogo solo en contexto de empresa permitido.
3. No se muestran funcionalidades futuras como vendibles ni se asigna acceso con un click.
4. Estado comercial desconocido se comunica como tal; un usuario no ve asientos de terceros.
5. Sin migraciones, precios nuevos, cambios de Stripe Live, cargas de datos de clientes ni envíos.
6. Se evalúan TypeScript, contratos del catálogo y rutas, visual web/móvil, autenticación y aislamiento multiempresa antes de aprobar despliegue.

## Próxima fase
Conciliar **feature.id ↔ plan/entitlement ↔ módulos heredados ↔ contrato** con lecturas autorizadas y una tabla de cobertura. Las inclusiones comerciales no se fijarán por suposiciones y requerirán revisión de contratos existentes. Después implementar `Mi plan` con diferencias verificadas y posibles ampliaciones, separando simulación de precio y confirmación de Stripe.
