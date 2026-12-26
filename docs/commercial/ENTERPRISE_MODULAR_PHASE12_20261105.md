# Enterprise Modular · Fase 12: decisiones comerciales en QA

**Estado:** Implementación propuesta en PR #589, no publicada. No es un sistema de cobros ni el mecanismo de permisos.

## Qué se agregó

- `lib/enterprise-quote-owner-actions-server.ts`: interruptor adicional `GARCILOGA_ENTERPRISE_QUOTE_OWNER_ACTIONS=1`, además de todos los requisitos existentes de sandbox, esquema revisado, persistencia y lectura del propietario. Desactivado por defecto.
- `POST /api/enterprise-modular/owner-decision`: operación de aprobar o rechazar exclusivamente en sandbox habilitado. Verifica Origin, usuario autenticado, límites de frecuencia, formulario pequeño, UUID de cotización/request-key, revisión esperada y confirmación explícita. Vuelve a obtener el expediente con autenticación de propietario, comprueba estado `submitted`, vigencia e importe correcto y llama al adaptador transaccional existente.
- `quote-owner-decision-controls.tsx`: controles visuales con confirmación, bloqueo durante envío y solicitud de motivo al rechazar. No aparece si no están todos los requisitos.
- Lógica `reject`: motivo de 10 a 500 caracteres, persistido como un nuevo evento append-only. No altera el precio ni la propuesta.
- El historial de Dirección muestra el motivo de rechazo al propietario.
- Prueba estática `tests/enterprise-quote-owner-actions-static.test.mjs` y extensión de tests unitarios del ciclo de vida.

## Invariantes de negocio

1. **Aprobación comercial no es pago.** La respuesta de la API siempre indica `createsCharge:false` y `grantsEntitlements:false`.
2. **Prohibido producción:** `workspaceSandboxEnabled()` rechaza production y referencias de Supabase productivo, incluso si se configuraron banderas de venta.
3. **Owner real:** el expediente y el adaptador verifican sesión, perfil propietario y vínculo con organización interna, nunca basta un rol enviado por el navegador.
4. **Cotización vigente:** solo propuesta `submitted` antes de expiración y con importe confirmado. Toda actualización usa control transaccional de revisión esperada.
5. **Rechazo documentado:** motivo obligatorio, preservado con actor y revisión en historial no actualizable.
6. **Retos de seguridad:** CSRF por origen, rate-limit en DB, validación estricta de formulario y token idempotente `request_key`. Estos controles deben probarse contra QA antes de activarlos.

## Estado de QA y bloqueo actual

El proyecto de QA auditado en lectura carecía de `platform_internal_organizations`, `enterprise_modular_quotes`, `enterprise_modular_quote_revisions` y `enterprise_quote_commit`. No se ha instalado ni ejecutado el SQL de revisión. Por lo tanto, la nueva API está **apagada** y no se ha registrado ninguna aprobación real.

Continúa pendiente resolver los trabajos fallidos de GitHub CI/seguridad, instalar un entorno desechable para probar CAS e idempotencia, revisar los advisors Supabase, QA de multitenancy/roles y validar los flujos operativos de Stripe Test.

## Siguiente acción técnica

Reconciliar el esquema de sandbox antes de permitir operaciones, ejecutar tests y verificar conflictos con dos transacciones simultáneas. Una vez confirmada la base, probar aprobación/rechazo de propuestas ficticias sin cargos. La oferta y los precios Live todavía requieren aprobación expresa del propietario.
