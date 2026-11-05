# Enterprise Modular · Fase 13 · Solicitud empresarial persistente (QA)

Estado: código preparado en PR #595; no desplegado a producción ni habilitado con datos reales.

## Recorrido del cliente

La página `/teams/[organizationId]/cotizador-modular` sigue siendo una propuesta NO comercializable. Cuando **todas** las condiciones de sandbox y esquema verificado estén configuradas, los administradores y propietarios de organizaciones podrán:
1. Simular precio anual, módulos y empleados sin cambios en su contrato.
2. Guardar un borrador persistente y modificarlo mientras no esté enviado.
3. Reabrir uno de sus últimos 15 expedientes, con su estado y revisión real.
4. Aceptar expresamente el envío a **revisión no vinculante**, sin autorizar pagos.
5. Enviar la solicitud a Garciloga; su estado cambia a `submitted` y podrá revisarla el propietario en el panel existente.

La UI no muestra acciones de contratación ni genera acceso a módulos.

## Backend nuevo

- `lib/enterprise-quote-form.ts`: analiza planes, módulos, bundles, licencias (5 a 100.000) y vuelve a calcular el importe exclusivamente en el servidor. Ignora importes y permisos suministrados por el cliente.
- `lib/enterprise-quote-customer-server.ts`: lectura server-only para administradores verificados de **su empresa** y fuera de una sesión de soporte. Lista acotada a 15 expedientes y lectura puntual de snapshot y precio, con verificación completa frente al catálogo.
- `GET/POST /api/enterprise-modular/customer-quote`: historial/expediente, alta de borrador, revisión y envío con consentimiento. Protege Origin, UUID, límite de tamaño, rate-limit, membresía activa, organización interna, versión y consentimiento. Usa la función transaccional `enterprise_quote_commit` del adaptador anterior.
- `customer-quote-controls.tsx`: formulario accesible con recuperación de historial y reintentos idempotentes que reutilizan **tanto el mismo quoteId como el request_key** si se pierde la respuesta de guardado.

## Bandera adicional (solo QA)

`GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS=1` exige simultáneamente:
- `workspaceSandboxEnabled()` verdadero (proyecto y host Supabase expresamente de QA; Vercel no producción).
- `GARCILOGA_ENTERPRISE_MODULAR_PREVIEW=1`.
- `GARCILOGA_ENTERPRISE_QUOTE_WRITES=1` y `GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED=1`.

Por defecto no se muestran ni llaman operaciones de persistencia. Las banderas **no sustituyen** la aplicación de migraciones revisadas ni validan por sí mismas la infraestructura. No habilitarlas en producción.

## Verificaciones y limitaciones pendientes

- La QA real aún carece de la organización interna del propietario y de las tablas/RPC de cotización. Antes de habilitar los interruptores, reconciliar esquema y probar permisos multiempresa con sesiones reales.
- Correr pruebas `tests/enterprise-customer-quote-flow.test.mjs`, TypeScript y Next.js con Vercel Preview; probar flujo autenticado por rol empresa y por owner.
- Probar dos transacciones PostgreSQL simultáneas, pérdida de respuesta y reintento con idéntica clave en cada transición.
- Los importes son propuestas no aprobadas para venta. No se vinculan a Stripe Live, contratos heredados, facturas o entitlements.
- No emitir cotizaciones vinculantes ni garantías de disponibilidad de módulos aún no conciliados.

No se han aplicado migraciones SQL, fusionado el PR ni cambiado producción.
