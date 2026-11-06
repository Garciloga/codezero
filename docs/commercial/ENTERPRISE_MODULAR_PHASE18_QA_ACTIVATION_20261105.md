# Enterprise Modular — Fase 18 · Activación transaccional de licencias en QA

**Fecha:** 5 de noviembre de 2026. **Rama:** `integration/enterprise-modular-main-20261105`, PR #595 **DRAFT**.

## Qué se implementó

Se conectó el pago anual validado en Stripe **TEST** con la tabla **real** de derechos de acceso de Garciloga `public.organization_module_entitlements`, mediante una transacción PostgreSQL limitada al proyecto **Supabase QA**. Esto permite probar que los permisos se conceden correctamente, sin encender precios o contratos de producción.

Una factura TEST por sí sola **nunca concede derechos**. El flujo exige:

1. Empresa externa activa, diferenciada de la organización interna de Garciloga.
2. Sesión confirmada del **propietario de Garciloga**, verificada por el backend; queda registrado su ID como aprobador.
3. Cotización de esa empresa con consentimiento del cliente, importes recalculados y decisión `owner_approved` del mismo propietario, sin haber expirado.
4. Comprobante persistente de `invoice.paid` Stripe TEST, ya contrastado por webhook firmado con cliente, Price, suscripción y anualidad; el período pagado debe estar vigente y el total previo a impuestos debe coincidir con la cotización.
5. Certificación explícita de **cada** componente que se vende, incluido el plan base, contra el catálogo real `commercial_modules`. Deben coincidir `catalog_version` y **todas** las claves `entitlement_keys`; no se permiten permisos inventados ni concesiones parciales.
6. Ausencia de contrato/órdenes de cobro anteriores que requieran migración. Los permisos gratuitos de lanzamiento `launch_included_unbilled_20261104` se **conservan**. Ninguna clave preexistente puede sobrescribirse.
7. Autorización final adicional del propietario para **esa factura**, solicitada desde el expediente de Dirección con checkbox de consentimiento, origen/CSRF de confianza, rate-limit e identificador idempotente.

La operación `public.enterprise_modular_qa_apply_paid_contract` bloquea la fila de la empresa, comprueba los invariantes y aplica todas las claves autorizadas en una sola transacción. No actualiza Stripe, no cobra, no modifica `organization_contracts` y no aplica pagos LIVE. Los cambios se registran en `enterprise_modular_qa_activations`, con historial inmutable e índice único por organización y factura.

## Seguridad

- RPC `SECURITY INVOKER` con `search_path=''`, `EXECUTE` únicamente `service_role`. `anon` y `authenticated` no pueden ejecutar.
- Tablas nuevas `enterprise_modular_qa_certifications` y `enterprise_modular_qa_activations` con RLS, sin grants directos a clientes. Una certificación queda **vacía por defecto**: ninguna función propuesta está actualmente habilitada para activar.
- No se pueden activar automáticamente `Essential` ni `Growth` sin una correspondencia de plan base aprobada. El piloto `Enterprise Base` solo acepta la clave real `plan_enterprise`; `workforce_pro` no puede confundirse con una clave distinta de `time_tracking`. Esto **no certifica** las funciones de Time Off, documentos, Harkat, Finanzas, Nara ni el resto de un bundle.
- La certificación aprobada no se puede editar ni borrar: trigger `enterprise_modular_qa_certification_guard`, aplicado solamente a QA.\n- La acción de servidor `lib/enterprise-qa-paid-contract-activation-server.ts` exige a la vez:
  `GARCILOGA_ENTERPRISE_QA_LICENSE_ACTIVATION=1`,
  `GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED=1`,
  el entorno sandbox, flags existentes de aprobación del propietario y Stripe Test. **Todos los nuevos flags apagados por defecto**.
- `POST /api/enterprise-modular/qa-paid-activation` valida sesión con email confirmado, origen, usuario, UUID, edición y consentimiento expreso. Respuesta `qaOnly:true` y `touchesLiveBilling:false`.

## Evidencias de QA

- Migración `qa_enterprise_modular_owner_paid_contract_activation_20261105` aplicada **solo a Supabase QA** y posterior parche `qa_enterprise_modular_activation_preserve_free_launch_rights_20261105`.
- Caso real descubierto: las empresas nuevas reciben `performance_reviews` gratuito de lanzamiento; el motor inicial lo bloqueaba. Se corrigió para conservarlo sin sustituirlo y seguir rechazando cualquier derecho pagado o clave ya existente.
- `docs/commercial/sql/ENTERPRISE_MODULAR_QA_ACTIVATION_SMOKE_ROLLBACK_20261105.sql`: **12/12 comprobaciones SQL PASS** con usuarios QA reales y una empresa/cotización/factura sintéticas. Probó aprobación, falta de pago, falta de certificación, manager bloqueado, colisión con licencias existentes, concesión atómica de dos claves canónicas, replay idempotente, segundo intento bloqueado y ausencia de ejecución de RPC pública. **ROLLBACK** al final; no dejó empresas ni licencias de prueba.
- Auditoría de Supabase: 0 certificaciones, 0 activaciones, 0 cotizaciones y 0 anualidades TEST persistentes. RLS activa; `anon/authenticated` sin permisos de RPC. Tres índices de FK añadidos por `qa_enterprise_modular_activation_owner_catalog_fk_indexes_20261105`. Los avisos `rls_enabled_no_policy` son intencionales por ser tablas exclusivas de backend.
- Pruebas unitarias/estáticas: `tests/enterprise-modular-qa-paid-activation.test.mjs`, integradas en `scripts/enterprise-modular-offline-check.mjs` y en el workflow dedicado.
- La última Preview de Vercel `dpl_Ex15B9Z23tyogW6Bj5LCDaaJgFWN` fue solicitada para el último commit de código, **sin afirmar READY ni número de tests hasta leer los logs**.

## Alcance aún no terminado

**Esta fase demuestra un mecanismo de activación real en QA, no un derecho vendible en producción.** Para pasar a Live faltan: certificación por módulo y ruta backend/RLS (Harkat, Finanzas, Nara, Time Off, documentos, etc.), precios comerciales aprobados, obligaciones fiscales/CFDI e IVA, migración contractual de clientes existentes, registro de suscripciones Live, renovación/cancelación/reembolso con revocación o gracia de permisos, pruebas con eventos auténticos de Stripe Test y la aprobación final del propietario para encender pagos y planes.

No aplicar estas migraciones a producción sin revisión independiente del mecanismo de facturación. El PR permanece DRAFT y no está fusionado.

## Revisión de la compilación

La primera compilación del código de fase18 (commit `2453c8b5cca18792ed265afb3488001facfd47ea`) ejecutó **123 pruebas aprobadas, 0 fallidas**; su estado final debe comprobarse por separado. La última mejora del guard de certificaciones y sus dos casos SQL elevan el total transaccional a **12/12**, con `ROLLBACK`; requieren compilación del último commit para certificar código completo.\n