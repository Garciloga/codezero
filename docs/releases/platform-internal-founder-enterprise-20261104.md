# Garciloga · empresa interna Enterprise sin costo (4-nov-2026)

## Objetivo
La organización interna Garciloga del propietario **no es un cliente Free de cinco plazas**, ni una cuenta comercial con facturación. El fundador debe tener los permisos completos de los módulos *efectivamente implementados y publicados*. Los clientes conservan las restricciones normales.

## Conversión única y segura
- Origen: empresa Free Garciloga preexistente (UUID `028b4041-8f7b-4065-bce1-8522df021fba`).
- La transacción verifica que el propietario es el mismo responsable de esa organización, tiene rol `profiles.role='owner'`, está activo y su correo está confirmado.
- Conserva el UUID, responsable, miembros, invitaciones y registros Free históricos; archiva Free y habilita la organización como Enterprise.
- Crea un registro protegido `platform_internal_organizations`, máximo una empresa interna. RLS y acceso restringido a `service_role`.
- Cambia únicamente la regla `exclude_platform_owner_member` para permitir a ese propietario en su empresa interna; sigue excluido de empresas de clientes.
- Plan Enterprise interno con referencia `GARCILOGA-PLATFORM-INTERNAL-NO-CHARGE`, sin suscripción, cobro, invoice ni Stripe. `seat_limit=100000` satisface la estructura existente, pero `enforce_company_capacity` exceptúa a la empresa interna de la capacidad de clientes.
- `codezero_private.org_module_access`, `public.suite_module_access` y `commercial_recompute_entitlements` conceden derechos internos basados en la pertenencia activa, protegiendo el aislamiento multiempresa.
- Los derechos comerciales se reflejan en `organization_module_entitlements` con `seat_limit=0`, válidos como concesión interna, incluso los módulos de Time Tracking y Performance, y se habilitan las autorizaciones reales de Operaciones e Inteligencia Empresarial.
- El perfil personal permanece en Enterprise y `account_entitlements` (vista) le devuelve cuota `-1` en ejercicios, exámenes, IA y proyectos; la rutina `consume_quota` ya interpreta negativos como ilimitados.
- Se prepara un empleado interno y zona horaria del módulo `tt_*`, con política de referencia MX_LFT, sin datos inventados de sueldo, horario, registro de entrada o nómina.

## Producto
- Menú, perfil y panel muestran «Garciloga · Empresa interna Enterprise», no la invitación de cinco plazas Free.
- Módulos empresariales accesibles directamente desde las rutas autorizadas.
- Facturación/checkout de complementos y actualización de contrato se bloquean en servidor para esta empresa. Las empresas de clientes conservan Stripe.
- No se modifica el plan o las cuotas de ninguna cuenta de cliente; el propietario de la plataforma no obtiene acceso a otros tenants.
- `create_company_invitation` tiene una excepción específica para la empresa interna, por lo que tampoco aplica el límite de asientos comerciales al emitir nuevas invitaciones. Su contrato sigue declarando 100000 por compatibilidad estructural, no como límite operativo de invitaciones.
- La edición de contrato se bloquea tanto en API como en `set_company_contract`, y el checkout comercial se bloquea en la capa de servidor.
- La existencia de una concesión interna **no significa** que funciones incompletas o servicios externos desconectados estén automáticamente implementados. Se seguirán requiriendo validaciones reales por módulo.

## Validación
- Migración SQL ensayada en la base de producción dentro de `BEGIN/ROLLBACK`, sin cambios persistentes: Enterprise, afiliación owner, cuotas -1, acceso a Time Tracking/performance, autorizaciones empresariales, ausencia de checkout Stripe, ficha TT y política inicial.
- Pruebas estáticas: `node --test tests/platform-internal-owner-entitlement.test.mjs`; integradas en `prebuild`.
- Postdespliegue: verificar rol owner, tabla interna, equipo, contratos sin cobro, derechos, UI del perfil, ningún Checkout y Vercel READY.
- E2E autenticada de cada módulo y servicios externos: **pendientes de certificación**, no marcar todo como PASS.

## Secuencia y reversión
1. Compilar un preview exacto del PR y revisar los cambios.
2. Fusionar a main.
3. Aplicar `supabase/migrations/20261108130000_platform_internal_owner_unrestricted.sql` en producción (una sola vez).
4. Publicar commit fusionado en Vercel producción y confirmar dominios.
5. Comprobar el acceso a `/teams/028b4041-8f7b-4065-bce1-8522df021fba`, a `/asistencia?empresa=...` y a las rutas del panel.
6. Ante error de UI, hacer rollback del deploy. **No** desactivar ni borrar la empresa interna/contrato mediante un simple rollback SQL; verificar primero las nuevas operaciones y conservar el historial original.
