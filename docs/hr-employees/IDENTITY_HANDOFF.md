# Garciloga · RR. HH. ↔ Identidad · contrato de integración (borrador)

**Propietaria de este documento:** Frente 2 (RR. HH.). **Estado:** diseño técnico, no desplegado ni integrado.

## Identificadores y responsabilidades

- RR. HH. registra `hr_invitation_intents.id` y devuelve ese identificador como `requestId`. El evento de auditoría `hr_employee_events.id` es **otro UUID**; `data.requestId` referencia a la intención durable.
- Identidad debe crear/encontrar su propia `organization_invitations.id` y vincularla a esa intención dentro de su dominio. La existencia de una invitación con el mismo correo y empresa **no demuestra por sí sola** que provenga de esa intención.
- Identidad es responsable de envío, verificación de correo, aceptación, sesión, membresía y del registro durable de la correspondencia `(organizationId, requestId, identityInvitationId)`.
- RR. HH. **no** envía correos, crea cuentas, aprovisiona membresías, realiza cobros ni reserva licencias.

## Secuencia aprobable (no operativa todavía)

1. Un administrador del tenant solicita una invitación con `hr_request_invitation_intents(p_org,p_employees)`. La respuesta solo reconoce la intención y **delivered=false**.
2. El sistema de Identidad, desde infraestructura de su dominio, recupera y valida `requestId`, `employeeId`, `organizationId` y el correo laboral. Registra la correspondencia entre la intención de RR. HH. y su propia invitación en almacenamiento **propio de Identidad**. No debe usar sólo una búsqueda por correo para inferir esa correspondencia.
3. Tras la aceptación real, el adaptador **servidor a servidor** de Identidad corrobora el correo confirmado en Auth y la membresía activa antes de solicitar la activación de RR. HH. Ningún token de un administrador de RR. HH. debe poder afirmar la aceptación.
4. Solo el adaptador confiable con `service_role` llama `hr_acknowledge_verified_identity(p_org,p_employee,p_intent,p_identity_invitation,p_user,p_confirmed_email)`.
5. La RPC comprueba, de nuevo en PostgreSQL, empresa, empleado pendiente, solicitud existente, correo confirmado en Auth, membresía activa, invitación de Identidad aceptada por ese usuario, no revocada, aceptada antes de `expires_at` y a partir de la creación de la intención. Actualiza empleado y auditoría en una transacción.
6. El mismo comprobante puede reintentarse sin producir un segundo evento de activación; un par distinto de `requestId` e `identityInvitationId` se rechaza.

**Importante:** los pasos 2 y 3 siguen pendientes del equipo de Identidad. Las verificaciones de la RPC en el borrador SQL prueban pertenencia y cronología, pero **no tienen forma de demostrar por sí solas la correspondencia creada en el paso 2**. Ese vínculo debe implementarse y verificarse en el adaptador confiable del frente 1 antes de aplicar o utilizar esta RPC.

## Contrato mínimo de pruebas E2E pendientes

- La respuesta de `hr_request_invitation_intents`, la fila `hr_invitation_intents.id` y `hr_employee_events.data.requestId` coinciden exactamente.
- La invitación sin aceptación, revocada, aceptada al vencer o después de `expires_at`, o aceptada antes de la intención no activa al empleado.
- Los usuarios con correo sin confirmar, membresía inactiva o de otra empresa no pueden activar el registro.
- `authenticated`/admin/owner de RR. HH. no tiene `EXECUTE` sobre la RPC de confirmación. Solo un cliente secreto de servidor autorizado puede invocarla.
- La activación aceptada se audita sin registrar tokens de acceso ni secretos.
- El reintento exacto es idempotente; el cambio de invitación, usuario o solicitud no es un reintento equivalente.
- Ejecutar los tres SQL de RR. HH. en ese orden sobre **PostgreSQL desechable y aislado**, sin aplicar DDL sobre el Supabase QA compartido antes de revisión coordinada.

## Restricciones de publicación

Todo el código sigue en `workstream/hr-employees`; estos archivos SQL son `*.DRAFT.sql` y **no** son migraciones activas. Se requiere revisión del dueño de Identidad, pruebas reales de PostgreSQL/RLS, suite Node/typecheck y E2E antes de declarar la integración finalizada.
