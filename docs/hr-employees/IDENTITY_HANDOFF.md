# Garciloga · RR. HH. ↔ Identidad · contrato de integración (borrador)

**Propietaria de este documento:** Frente 2 (RR. HH.). **Estado:** diseño técnico, no desplegado ni integrado.

## Identificadores y responsabilidades

- RR. HH. registra `hr_invitation_intents.id` y devuelve ese identificador como `requestId`. El evento de auditoría `hr_employee_events.id` es **otro UUID**; `data.requestId` referencia a la intención durable.
- Identidad debe crear/encontrar su propia `organization_invitations.id` y vincularla a esa intención dentro de su dominio. La existencia de una invitación con el mismo correo y empresa **no demuestra por sí sola** que provenga de esa intención.
- Identidad es responsable de envío, verificación de correo, aceptación, sesión, membresía y de demostrar el origen de la correspondencia `(organizationId, requestId, identityInvitationId)`. RR. HH. conserva un vínculo inmutable, exclusivamente servidor, mediante `hr_link_identity_invitation`.
- RR. HH. **no** envía correos, crea cuentas, aprovisiona membresías, realiza cobros ni reserva licencias.

## Secuencia aprobable (no operativa todavía)

1. Un administrador del tenant solicita una invitación con `hr_request_invitation_intents(p_org,p_employees)`. La respuesta solo reconoce la intención y **delivered=false**.
2. El sistema de Identidad, desde infraestructura de su dominio, recupera y valida `requestId`, `employeeId`, `organizationId` y el correo laboral. Registra la correspondencia entre la intención de RR. HH. y su propia invitación en almacenamiento **propio de Identidad**. No debe usar sólo una búsqueda por correo para inferir esa correspondencia.
3. Antes de solicitar la activación, el adaptador privado de Identidad enlaza la invitación concreta con la intención utilizando `hr_link_identity_invitation(p_org,p_employee,p_intent,p_identity_invitation)` (autorización `service_role`). Este registro es inmutable: el mismo enlace se puede reintentar, pero no cambiar a otra invitación.
4. Tras la aceptación real, Identidad verifica por su cuenta correo y membresía activos. Ningún administrador de RR. HH. puede afirmar la aceptación.
5. Solo el adaptador confiable con `service_role` llama `hr_acknowledge_verified_identity(p_org,p_employee,p_intent,p_identity_invitation,p_user,p_confirmed_email)`.
6. La RPC comprueba, de nuevo en PostgreSQL, el vínculo inmutable y empresa, empleado pendiente, solicitud existente, correo confirmado en Auth, membresía activa, invitación de Identidad aceptada por ese usuario, no revocada, aceptada antes de `expires_at` y a partir de la creación de la intención. Actualiza empleado y auditoría en una transacción.
7. El mismo comprobante puede reintentarse sin producir un segundo evento de activación; un par distinto de `requestId` e `identityInvitationId` se rechaza.

**Importante:** el nuevo registro `hr_identity_invitation_links` demuestra en la base qué identificadores se vincularon, pero no prueba quién originó legítimamente la solicitud de Identidad. Los pasos 2–4 siguen pendientes de implementación y revisión por el dueño del Frente 1. El adaptador de Identidad debe validar los hechos antes de llamar las RPC privilegiadas; no se debe inferir el origen solo por correo, empresa o fechas.

## Restricciones adicionales del vínculo privado

- Aunque `service_role` pueda ejecutar `hr_link_identity_invitation`, tiene revocados los permisos de acceso directo a la tabla `hr_identity_invitation_links`. El procedimiento privilegiado, y no un INSERT manual, debe verificar la correspondencia antes de almacenar el vínculo.
- La base debe exigir mediante clave foránea compuesta que `(organization_id, employee_id, intent_id)` pertenezcan a la misma intención HR. No basta con que cada identificador exista por separado.
- Un trigger de inserción en la tabla privada comprueba también que `identity_invitation_id` pertenezca a la misma empresa y correo. La FK contra el ID de una invitación de Identidad por sí sola no impide enlazar un registro de otra empresa. Esta defensa adicional no modifica el esquema de Identidad.
- Los enlaces son append-only. Para corregir una invitación vencida, revocada o incorrecta hace falta un flujo explícito y coordinado de nueva intención; no se debe reasignar silenciosamente el identificador de una intención previa.
- Las pruebas aisladas de PostgreSQL deben demostrar **por separado** la denegación de acceso directo para `service_role` y la activación de triggers inmutables cuando un propietario de tabla intenta alterar registros históricos.
## Contrato mínimo de pruebas E2E pendientes

- La respuesta de `hr_request_invitation_intents`, la fila `hr_invitation_intents.id` y `hr_employee_events.data.requestId` coinciden exactamente.
- El intento de activar una intención sin vínculo previo o con una invitación diferente se rechaza. La vinculación es solo `service_role`, idempotente y no admite reasignación.
- La invitación sin aceptación, revocada, aceptada al vencer o después de `expires_at`, o aceptada antes de la intención no activa al empleado.
- Los usuarios con correo sin confirmar, membresía inactiva o de otra empresa no pueden activar el registro.
- `authenticated`/admin/owner de RR. HH. no tiene `EXECUTE` sobre la RPC de confirmación. Solo un cliente secreto de servidor autorizado puede invocarla.
- La activación aceptada se audita sin registrar tokens de acceso ni secretos.
- El reintento exacto es idempotente; el cambio de invitación, usuario o solicitud no es un reintento equivalente.
- Ejecutar los cuatro SQL de RR. HH. en orden: records, workflows, identity_links, verified_identity sobre **PostgreSQL desechable y aislado**, sin aplicar DDL sobre el Supabase QA compartido antes de revisión coordinada.

## Restricciones de publicación

Todo el código sigue en `workstream/hr-employees`; estos archivos SQL son `*.DRAFT.sql` y **no** son migraciones activas. Se requiere revisión del dueño de Identidad, pruebas reales de PostgreSQL/RLS, suite Node/typecheck y E2E antes de declarar la integración finalizada.
