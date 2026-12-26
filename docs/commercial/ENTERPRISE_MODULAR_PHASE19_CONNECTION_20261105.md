# Enterprise Modular · Fase 19 — Conexión de cotización, Stripe Test, certificación y licencias

**Fecha:** 2026-11-05. **PR:** #595 (DRAFT). **Rama:** `integration/enterprise-modular-main-20261105`. **No se realizó merge ni deploy a producción.**

## Flujo integrado en código

1. **Empresa (manager autenticado)**: selecciona plan y módulos de la propuesta, obtiene importe anual sin impuestos, crea y envía cotización con consentimiento; las acciones permanecen restringidas a sandbox.
2. **Dirección (propietario verificado)**: revisa cotización e historial, confirma o rechaza la propuesta. La aprobación no crea un cobro, contrato o licencia.
3. **Stripe TEST**: Checkout crea suscripción anual solo con `sk_test_` y precio/cantidad/importe validados. El webhook firmado verifica organización, quote ID, revisión, cliente, suscripción, Price, anualidad e impuestos y registra invoice/term inmutable. Las renovaciones y fallos se clasifican como observaciones, nunca como permisos.
4. **Certificación del catálogo**: un nuevo camino de revisión permite al propietario certificar **únicamente el plan Enterprise Base de QA, sin complementos**, después de validar que `commercial_modules.plan_enterprise` tiene el flujo legacy de contrato y exactamente `plan_enterprise` + `company_workspace`. Nunca se extiende esta aprobación a Harkat, Finanzas, Prisma, Workforce, Nara o Talent. El registro certificado no se puede alterar ni borrar. La acción exige consentimiento explícito y está apagada por defecto.
5. **Activación QA de derechos**: solo después de otro consentimiento final del propietario y factura de TEST firmada, `enterprise_modular_qa_apply_paid_contract` comprueba catálogo completo, solapamientos, claves exactas y owner. Inserta el certificado de activación y los derechos de QA atómicamente en `organization_module_entitlements`, preservando derechos gratuitos existentes. No modifica contratos ni Stripe Live.
6. **Dirección** muestra el estado de certificación, conflictos con contratos/órdenes anteriores, anualidades TEST e interfaz de activación protegida. La interfaz del cliente cuenta con estimador de cambios de seats TEST que exige pago verificado y nunca cobra.

## Conexiones realizadas en servicios externos

- **Vercel Preview (solo rama de integración)**: variables añadidas para marcar esquema QA verificado y dejar a **0** la activación, la certificación manual, registro/lectura de anualidades, estimación de seats y cancelación TEST. No alteran Production.
- **Stripe Test**: destino `we_1UYPtN2M1CexOW4yrYZIlcK7`, `livemode=false`, actualizado a los **6 eventos** requeridos: checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid, invoice.payment_failed, customer.subscription.updated, customer.subscription.deleted. **Permanece disabled** y con preview protegida; se requiere verificar recepción externa, bypass y firmas antes de habilitar.
- **Supabase QA**: esquema y RPC de activación implantados en fase18; 12 de 12 controles SQL de activación con `BEGIN`/ROLLBACK` pasaron. Tablas de certificación, activación, pagos y cotizaciones permanecen vacías. No hay cambios en producción.
- En `lib/enterprise-test-paid-term-server.ts`, los replays de factura también validan **fecha de fin del período**; un mismo evento con vencimiento alterado falla en vez de darse por recibido.
- La escritura de certificación manual se restringe al owner de la sesión, al catálogo canónico vigente y a la propuesta de base sin módulos. Una colisión con un certificado de otro owner se rechaza.

## Variables y política de habilitación

Nuevos flags en Vercel **Preview solo rama #595**:
- `GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED=1`.
- `GARCILOGA_ENTERPRISE_QA_BASE_CERTIFICATION=0` — desbloqueo manual de QA base, no ventas Live.
- `GARCILOGA_ENTERPRISE_QA_LICENSE_ACTIVATION=0` — desbloqueo final para licencias QA.
- `GARCILOGA_ENTERPRISE_TEST_PAID_TERMS=0`, `GARCILOGA_ENTERPRISE_TEST_PAID_TERMS_READ=0`.
- `GARCILOGA_ENTERPRISE_TEST_SEAT_PREVIEW=0`, `GARCILOGA_ENTERPRISE_TEST_CANCELLATIONS=0`.

Estas funciones además dependen de los flags de cotizaciones, controles de owner, Checkout/Webhook y credenciales **de QA exclusivamente**. No es correcto habilitar ningún flag hasta verificar que `SUPABASE_SECRET_KEY` corresponde exclusivamente a Supabase QA y `STRIPE_TEST_SECRET_KEY` empieza con `sk_test_` real, guardados en Vercel sin revelar secretos en chat o repositorio.

## Evidencia y bloqueos

- Tests: `tests/enterprise-modular-qa-integration.test.mjs` y suite anterior incluidas en el runner offline y workflow. Nuevo Preview Vercel `dpl_8851uX4Tv26b3dAVyPBSggdBbCHf` solicitado para commit `9a36c5eb1e2475555bf31c6424a5a08d270600f1`. Revisar resultado final (unit, TypeScript, Next.js) antes de declarar compilación aprobada.
- **Faltan pruebas auténticas de manager y propietario vía navegador, Stripe Test con webhook firmado y conformidad de cada módulo**. El destino TEST no se ha activado; no afirmar contratación operativa E2E.
- **Fuera de alcance de este deploy**: facturación Live, impuestos/CFDI aprobados, prorrateos/reembolsos reales, activación de módulos pendientes de certificación, migración automática de contratos antiguos, descuentos, cargos y derechos de clientes en producción.
- GitHub Actions no se usa como bloqueo automático de desarrollo; la evidencia de Vercel y SQL deben revisarse igualmente. **No fusionar #595 ni habilitar ventas Live**.

## Nota

La certificación base QA prueba correspondencias de claves de un contrato existente, no el derecho a cobrar el precio propuesto. Ninguna sección «próximamente» debe ocultarse ni ninguna funcionalidad nueva venderse por esta prueba.
