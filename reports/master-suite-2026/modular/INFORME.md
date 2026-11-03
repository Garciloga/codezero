# Continuación — catálogo modular, autorizaciones y seats

3 de noviembre de 2026. Continúa el PR [#482](https://github.com/Garciloga/codezero/pull/482), sobre `901db4fd`. Código: `20589445481e6192287742532dfbfb4ca3dac3c3`.

**Estado: código integrado y staging verificado; nueva migración QA bloqueada por el conector.** La autorización del usuario para aplicarla exclusivamente en `garciloga-qa` ya fue recibida. No falta otra aprobación del usuario. Tres llamadas a `apply_migration`, incluida una posterior a esa confirmación, devolvieron `This confirmation expired after 2 minutes`. Una consulta posterior confirmó que ni la función ni las columnas nuevas existen aún en QA. No se intentó aplicar el DDL por una vía que eludiera esa confirmación. Producción no se modificó.

## Inventario y avance respecto a las diez solicitudes

| # | Solicitud | Estado al comenzar esta continuación | Cambio de esta continuación / estado |
|---|---|---|---|
| 1 | Página pública Suite | Primer lote integrado y probado en cuatro idiomas | Se conserva. `/suite` del nuevo staging responde 200. |
| 2 | Comunicados | Backend y primeras tres migraciones QA verificadas; E2E autenticado pendiente | Sin cambios de permisos ni superficies en este bloque. |
| 3 | Stripe Tax y CRM fiscal | Consulta privada Stripe y adaptadores probados; Test Mode real y persistencia universal pendientes | No se alteraron cálculos, cobros, precios o webhooks. Sigue pendiente validación Stripe Test Mode real. |
| 4 | Onboarding | Preferencia por cuenta integrada y probada en SQL QA; E2E de nuevo inicio pendiente | Se conserva. |
| 5 | CRM del propietario | Dirección, pipeline y fichas 360° existentes; consulta fiscal añadida en primer lote | Nuevo acceso al panel privado de catálogo, concesiones, planes, licencias empresariales e historial. Activación pendiente de migración y configuración QA. |
| 6 | Marketing | Mensajes Suite y Talent condicionados a disponibilidad | Sin nuevas promesas públicas de compra o disponibilidad universal. |
| 7 | Diseño | Suite pública verificada; auditoría global pendiente | Nuevas vistas usan componentes, temas y transiciones existentes. Chromium prueba los límites de acceso anónimo a 390/1440 px; no certifica el diseño autenticado. |
| 8 | Talent | Integración comercial, roles y flags existentes conservados | El catálogo admite capacidades identificadas de Talent, pero conceder un paquete no crea roles de reclutador ni habilita flags o acceso a candidatos. La adopción comercial universal sigue pendiente. |
| 9 | Prospectos | Captura idempotente, avisos al propietario y pruebas QA del primer lote | Se conserva. |
| 10 | Contratación modular | Catálogo `addons` y derechos individuales existentes; listas fijas y licencias por producto incompletas | Se extiende el catálogo real, con paquetes de capacidades, inclusiones por plan, concesiones individuales/empresariales, seats asignables, vigencia, revocación, auditoría e idempotencia. `Mis oportunidades` consulta el nuevo motor en backend. **El checkout universal de productos nuevos y su ciclo Stripe siguen pendientes**, no se presentan como completados. |

## Cambios de código efectivos

- Se amplía `addons`, sin crear otro catálogo comercial paralelo ni reescribir productos antiguos. Los nuevos productos pueden agrupar varias capacidades. Los productos existentes mantienen su configuración y sus condiciones.
- `account_addons` conserva sus registros y añade la procedencia del derecho. Las concesiones expresas exigen motivo y vigencia. Las funciones rechazan sobrescribir una suscripción o un registro anterior cuyo origen no sea una concesión nueva administrada por este flujo.
- `organization_addons` registra la licencia de cada producto y `organization_addon_seats` sus asignaciones. Una licencia empresarial no concede acceso automáticamente a toda la empresa.
- El propietario configura inclusiones por plan. Se rechaza retirar una inclusión mientras existan clientes o contratos activos, y modificar capacidades/público objetivo de un producto ya concedido o incluido en planes.
- Los cambios de catálogo, concesión, plan y asignación llevan identificador de solicitud y auditoría. Un reintento no se ejecuta dos veces; reutilizar el identificador para un comando distinto se rechaza.
- Los locks por producto y licencia serializan cambios de capacidad y asignación. La base comprueba el límite de seats; el botón deshabilitado es solo ayuda visual.
- Una capacidad personal portable puede usar una licencia empresarial asignada si el producto tiene público `both`. Consultar datos empresariales sigue requiriendo el tenant explícito y sus permisos originales. Los módulos exclusivamente empresariales no se convierten en acceso personal.
- Se conecta `hasOpportunitiesAccess` al motor nuevo. Se conservan las rutas de acceso existentes de Enterprise, operadores y suscripciones anteriores. Los datos de oportunidades continúan filtrados por el usuario verificado.
- No se crearon usuarios, se tocaron contratos activos ni se ejecutaron cobros. Las nuevas concesiones son permisos expresos, no prueba de pago ni facturas.

## Archivos y migración

- `lib/suite/modules.ts`: validación de productos y vigencia.
- `lib/suite/modules-server.ts`: consulta de derechos desde servidor con actor verificado y flag de activación.
- `app/api/suite/modules/route.ts`: consultas de acceso y comandos autorizados.
- `app/admin/direccion/modulos/page.tsx`: catálogo, paquetes, concesiones, inclusiones e historial del propietario.
- `app/my-modules/page.tsx`: derechos individuales y enlaces a empresas.
- `app/teams/[organizationId]/modules/page.tsx`: licencias y asignaciones del tenant; lecturas paginadas de integrantes y seats.
- `lib/opportunities-server.ts`, `app/modules/page.tsx`, `app/admin/direccion/page.tsx`: integración con controles y navegación existentes.
- `supabase/migrations/20261103140635_suite_modular_catalog_and_licenses.sql`: generada con la CLI local. **No aplicada** en QA ni producción.
- `supabase/qa/tests/suite-modular-catalog.sql`: prueba transaccional preparada para QA; todavía no ejecutada por ausencia del esquema.
- `supabase/rollback/suite-modular-catalog.sql`: reversión manual preparada, no ejecutada. Conserva registros originales y campos de procedencia; requiere exportar los datos nuevos antes de limpiar tablas.
- `tests/suite-modular-database.test.mjs`, `tests/suite-modular-policy.test.mjs` y `scripts/suite-modular-browser-check.mjs`: verificaciones reproducibles.

## Seguridad y evidencia

| Comprobación | Estado | Evidencia / alcance |
|---|---|---|
| SQL real en PostgreSQL aislado | PASS | Catálogo y contrato inmutable; derechos por cuenta/empresa; seats; caducidad y revocación; idempotencia; auditoría atómica; RLS y permisos directos. Cuatro casos de base de datos. |
| Validación y backend real | PASS | Tres casos adicionales prueban parser, licencia, integración del control de oportunidades y endpoint real con dependencias de autenticación controladas. |
| Regresiones seleccionadas | PASS, 130/130 | [regressions.txt](regressions.txt). Incluye las siete pruebas nuevas, oportunidades, Stripe, Talent, primer lote Suite, onboarding, marca y localización. No es toda la batería de la aplicación. |
| TypeScript | PASS | [typecheck.txt](typecheck.txt). |
| Compilación optimizada | PASS | [build.txt](build.txt); 270 páginas generadas con flag nuevo habilitado y configuración ficticia sin secretos. |
| Chromium sobre build optimizado | PASS, siete comprobaciones | [browser-access-results.json](browser-access-results.json) y [browser.txt](browser.txt): propietario anónimo recibe 404, vista personal redirige a login; GET/POST anónimos reciben 401 y origen externo recibe 403. Dos anchos para páginas protegidas. |
| Preflight Supabase QA | PASS | Existencia y RLS de las tablas anteriores inspeccionadas antes de preparar cambios. Se conservaron las políticas originales. |
| Nueva migración Supabase QA | BLOCKED | [qa-status.json](qa-status.json). El conector devuelve confirmación caducada incluso después de la autorización explícita. Lectura posterior confirma que no se aplicó. |
| Prueba funcional remota de nuevas licencias | NOT RUN | Requiere primero aplicar el esquema en QA. |
| E2E autenticado de propietario y tenant | BLOCKED | Sin sesión QA de navegador; las pruebas con dependencias controladas no lo sustituyen. |
| Stripe Test Mode / nuevo checkout universal | NOT RUN / PENDIENTE | No se añadieron cargos ni se activó un nuevo adaptador de cobro. Hace falta implementar y verificar el ciclo completo de los nuevos productos antes de comercializarlos por checkout. |
| Producción | SIN CAMBIOS | No se aplicaron migraciones, no se habilitó el flag ni se promovió staging. |

Ningún rol autenticado puede mutar directamente las cinco tablas nuevas ni ejecutar las RPC administrativas. Las RPC son `SECURITY INVOKER`, ejecutables solo por el cliente de servidor; revalidan propietario activo o administrador empresarial del tenant. Las políticas de lectura aíslan licencias y seats por pertenencia activa. Se prueban la denegación entre empresas y la ausencia de elevación del administrador empresarial a propietario global.

La prueba de capacidad usa PostgreSQL y locks presentes en el SQL; no se presenta como prueba de carga concurrente de producción con conexiones independientes.

## Commit, PR, entorno y despliegue

- Código: `20589445481e6192287742532dfbfb4ca3dac3c3`.
- Rama: `feat/master-suite-2026`; PR [#482](https://github.com/Garciloga/codezero/pull/482), borrador y sin fusionar.
- Staging: `dpl_GEJ8egXK36h8niHn2sNPGtgB2rgi`, destino explícito `staging`, estado **READY**.
- URL: https://codezero-ekv2r2ak6-codezerov1.vercel.app/suite . HTTP **200** comprobado.
- El nuevo endpoint devuelve **404** en staging: el flag permanece desactivado. No se anuncia que el catálogo administrativo nuevo esté operativo en ese entorno.
- La configuración del build local habilitó `GARCILOGA_SUITE_MODULES_ENABLED=1` para comprobar los límites anónimos de las rutas nuevas.
- QA DB continúa con las tres migraciones del lote anterior. La nueva migración está pendiente por el fallo del conector.

## Pasos restantes concretos

1. Resolver la confirmación caducada del conector Supabase y aplicar la migración ya autorizada **solo en `garciloga-qa`**. No pedir de nuevo permiso general ni usar producción como alternativa.
2. Ejecutar el SQL transaccional de QA y comprobar permisos/aislamiento con la base real; sus fixtures terminan en `ROLLBACK`.
3. Habilitar el flag únicamente en un entorno vinculado correctamente a QA y probar los formularios con sesiones de propietario, administrador empresarial, miembro y usuario de otra empresa.
4. Completar el adaptador configurable de precios/checkout y su ciclo Stripe (pago, renovación, cambios, cancelación, reembolso y reconciliación), preservando los adaptadores y contratos actuales. Sigue siendo necesario Stripe Test Mode; los importes fiscales deben proceder de Stripe.
5. Adoptar los derechos nuevos en los demás módulos manteniendo sus autorizaciones de datos, especialmente Talent. Una concesión de catálogo no sustituye consentimiento, rol de reclutador o políticas de candidatos.
6. Completar el resto de pendientes del informe principal. Este bloque no certifica el Master Suite completo.
