# Enterprise Modular · Fase 17B · Anualidades TEST inmutables

Fecha: 5 noviembre 2026. Rama `integration/enterprise-modular-main-20261105` / PR #595 **DRAFT**.

## Resultado desarrollado

1. `docs/commercial/sql/ENTERPRISE_TEST_PAID_TERMS_QA_ONLY_20261105.sql` crea `public.enterprise_modular_test_paid_terms` **solo QA**, con FK a comprobantes `invoice.paid`, intención Checkout, empresa/cotización/revisión, Price, asientos y total previo a impuestos. Un trigger rechaza datos que no coincidan con el comprobante TEST firmado y la revisión `owner_approved`.
2. Los registros son append-only: insertados una vez por factura/evento, sin posibilidad de UPDATE/DELETE por la aplicación. No afectan `organization_contracts`, `organization_module_entitlements`, suscripciones Stripe Live ni clientes. RLS habilitada, `anon`/`authenticated` sin permisos, `service_role` solo SELECT/INSERT.
3. `lib/enterprise-test-paid-term-server.ts` guarda de forma idempotente los términos TEST después de una factura pagada verificada y del comprobante persistido. Una repetición idéntica no duplica; una modificación de importe, empresa o factura provoca error. Cualquier fallo de persistencia devuelve 503 desde el webhook, para que Stripe pueda reintentar.
4. El webhook `lib/enterprise-test-webhook-server.ts` guarda esta evidencia SOLO si `GARCILOGA_ENTERPRISE_TEST_PAID_TERMS=1`, además de todos los controles QA preexistentes, después de verificar firma, factura, suscripción, precio, importe e identidad. No crea derechos.
5. `lib/enterprise-test-owner-evidence-server.ts` presenta en modo lectura un historial de períodos TEST (subtotal, impuestos, total, licencias y vigencia) solo al propietario autenticado. La UI de Dirección muestra ese historial cuando `GARCILOGA_ENTERPRISE_TEST_PAID_TERMS_READ=1` y también está habilitada la revisión de recibos y propietarios. Todo apagado por defecto.
6. La simulación de aumento/reducción de asientos TEST sigue sin actualizar suscripciones; la API exige una factura TEST pagada previamente registrada, ausencia de ambigüedad de manager/empresa y un preview de Stripe.

## QA aplicada y verificada

- Migración exclusiva a proyecto Supabase QA `lfbviwinvgcydgcpfezp`: `qa_enterprise_modular_test_paid_annual_terms_20261105`.
- El advisor señaló FK compuesta sin índice, solucionada por `qa_enterprise_test_paid_terms_intent_fk_index_fix_20261105` (SQL canónico incluye índice y parche está en `docs/commercial/sql/ENTERPRISE_TEST_PAID_TERM_FK_INDEX_QA_ONLY_20261105.sql`). Los avisos que quedan para esta tabla son `unused_index` por estar vacía y `rls_enabled_no_policy` intencional para una tabla solo backend.
- **11/11 comprobaciones SQL en transacción con ROLLBACK**: manager QA existente crea/envía cotización sintética, propietario verificado aprueba; el término anual exige recibo firmado, se bloquean duplicados, UPDATE, factura ajena y total fiscal manipulado. SQL: `docs/commercial/sql/ENTERPRISE_TEST_PAID_TERMS_SMOKE_ROLLBACK_20261105.sql`.
- Relectura posterior: 0 cotizaciones, 0 revisiones, 0 intenciones, 0 comprobantes, 0 términos de pago de TEST. RLS activa y ningún privilegio directo para `anon` ni `authenticated`.
- Nuevo `tests/enterprise-modular-test-paid-terms.test.mjs` y pruebas dinámicas/estáticas anteriores integradas al runner offline y workflow. Verificación de compilación más reciente solicitada a Vercel Preview `dpl_2wm5ih5ZwJjxVey9WVZq15xUqCQj` (commit `4a91c2ed9e292f5f0a143c7387b0d9c07ebec0ac`); **no afirmar READY hasta revisar su resultado**.

## No certificado aún

- Activación real de permisos después de pago, con contratos históricos, decisiones del propietario, impuestos y mapeos exactos de cada módulo, todavía no autorizada ni implementada en un circuito Live.
- Necesaria configuración de credenciales propias de QA en la rama protegida para completar compra TEST real, dos sesiones autenticadas y recepción de webhook auténtico. Destino Stripe TEST sigue deshabilitado; sin cobros ni suscripciones generados.
- Módulos del catálogo no certificados (especialmente Harkat, Finanzas y Nara como servicios empresariales independientes); cifras comerciales aún propuestas. Nunca describir estas funciones como ya adquiribles.
- No se ha fusionado el PR ni desplegado a producción. E2E generales no bloquean automáticamente, pero pagos/autorizaciones sí requieren evidencia de extremo a extremo.

La fase 17B crea una fuente auditable de QA para futuras decisiones contractuales, **no un mecanismo de entitlement**.
