# Contrato aditivo Talent 02 — propuesta ejecutable para 01/12

Contrato compartido conservado: 1.0.0. Extensión: proposal-v1, NO adoptada.
Fuentes: scripts/talent-02/schema.sql, rollback.sql, db-check.mjs y concurrency-check.mjs.
No se modifica lib/talent/core, lib/talent/server/authz.ts ni supabase/migrations.

## Modelo y permisos

| Pieza | Contrato |
| --- | --- |
| talent_clients.crm_account_id / crm_contact_id | Referencias explícitas al CRM existente, scope organización/cuenta y FK contacto/cuenta. Una cuenta no se vincula a dos tenants. Contacto/cuenta no se reasignan silenciosamente. |
| talent02_private.crm_scopes | Binding empresarial aprobado, aprobador y referencia; solo servidor. No se deduce de crm_accounts.organization_id, correo o dominio. |
| talent02_private.account_grants | Usuario, organización, cuenta; operate y authorize_publication separados, active=false por defecto. Requiere rol/membresía empresarial existentes. |
| talent02_private.candidate_assignments | Referencia al candidato original por cliente y tenant; escritura solo servidor, tras flujo aprobado de identidad/consentimiento 03/04. No crea consentimiento ni identidad. |
| talent02_briefs | Architect, responsable, revisión, fase y última petición. draft/review/authorized usan estado base draft; published usa open; closed usa cancelled. |
| talent02_brief_versions | Snapshot inmutable del brief y vacante por revisión. SELECT solo con RLS de la vacante; sin DML para usuarios. |
| talent02_audit | Eventos append-only con actor derivado de sesión, estado/revisión/digest y referencia de autorización. Sin respuestas de entrevistas ni adjuntos. |
| talent02_candidate_scope / talent02_crm_accounts / talent02_crm_contacts / talent02_permissions | Vistas security_invoker, consultadas con sesión y organización explícita. No exponen esquemas privados mediante PostgREST. |

Se reutilizan CRM_STAGES/crm_accounts/crm_contacts/crm_activities y APPLICATION_STAGES.
El pipeline comercial no mueve postulaciones y las postulaciones no cierran ventas.

RLS aditivo RESTRICTIVE estrecha los permisos de la fundación para clientes, vacantes,
candidatos/consentimientos, postulaciones y entidades relacionadas por aplicación/vacante.
No sustituye ni amplía los roles compartidos. Las cuentas/contactos/actividades CRM ganan
solo las lecturas y escrituras de seguimiento expresamente acotadas; no se concede escritura
comercial de stage, owner_id o vinculación empresarial. Validar todos los consumidores al adoptar.

Dos SECURITY DEFINER nuevos, con search_path vacío y EXECUTE público revocado:
- publication_authority: lookup booleano de autorización de otro aprobador; comprueba scope
  del llamador y rol/membresía/perfil/grant vigentes del aprobador. No devuelve datos de negocio.
- audit: solo trigger, sin EXECUTE para authenticated/service_role; escribe auditoría e historia
  que los usuarios no pueden falsificar. Sus lecturas se limitan a la vacante referenciada por FK.
El resto es SECURITY INVOKER. No se usa service_role para lecturas ordinarias.

## RPC

- talent02_grant_account_v1(staff, org, account, user, operate, publish, business_approver, reference):
  EXECUTE solo service_role; exige staff platform activo y aprobación de owner/admin empresarial,
  más rol Talent y membresía activos del destinatario. Nunca inserta/modifica member_roles.
  El llamador servidor debe verificar la sesión y evidencia del aprobador; no aceptar actor del navegador.
- talent02_client_v1(org, account, contact): binding idempotente bajo lock por organización/cuenta;
  valida permisos, contacto y cliente original. Cambiar el contacto en un reintento da conflicto.
- talent02_vacancy_v1(org, client, id, expected_version, request_id, action, payload):
  create/save/submit/review/authorize/publish/revoke/close. Lock de vacante, CAS e idempotencia.
  Misma petición/payload devuelve replay; payload distinto da conflicto. NULL de versión se rechaza.
  create recibe UUID estable y expected=0. save/create exigen draft+Architect completos.
  Publicación sin revisión y autorización vigente falla también mediante DML directo.
  Retirar publicación vuelve a draft conservando ID; nueva edición requiere nueva autorización.
  Historia guarda qué contenido fue revisado/autorizado aunque posteriormente se edite o revoque.
- talent02_followup_v1(org, account, request_id, body, next, at):
  nota+fecha de seguimiento en CRM, sin mover etapa. Request único actor/cuenta, hash y replay.
- talent_move_application_v1 permanece EXCLUSIVO para etapas. Se conserva moveApplication,
  request_id, expectedVersion y máquina de estados. No hay segunda máquina de postulaciones.

La API /api/talent/operations/[organizationId] valida comandos, origen exacto, bytes reales y
rate limit. Su actor se obtiene con requireTalent; datos por createServerSupabase.
TALENT_ENABLED + flags core/pipeline por organización + TALENT_FLAGS_DISABLED compartidos.
Gate adicional de adopción TALENT_OPERATIONS_SCHEMA_APPROVED=proposal-v1, ausente por defecto.
El SQL no inserta flags ni scopes/grants de usuarios reales.

## Correspondencia de roles

Personal Garciloga platform owner/admin: puede participar en provisionamiento aprobado; eso NO
lo convierte en owner empresarial. Para operar necesita membresía y rol Talent recruiter
preexistentes y scope explícito. Recruiter empresarial: mismas condiciones de scope.
Hiring manager: lectura de vacantes asignadas y scope correspondiente; sin permiso de escritura
del frente. Autorizador: capacidad empresarial explícita y vigente, no un rol implícito.
Candidato: su vínculo original; sin CRM ni datos internos. Externo: denegado hasta delegación aprobada.

## Consumidores fijados durante investigación

| Frente | Fuente | Integración |
| --- | --- | --- |
| 03 | #456, 788979fc4f93b2ddad5eee306dcb29b98e4984fa | talent_network_* sigue separado. Puente de identidad aprobado debe usar candidato existente y poblar assignments, sin duplicación ni consentimiento inferido. |
| 04 | #457, 5cf654855c88ace1dd18ab3d06ce0b2d2c45a8af | candidate_profiles.candidate_id y applications originales. Reconciliar su proyección talent_candidate_vacancies/published con autorización 02; no se importa ese esquema aquí. |
| 05 | #459, e91f1b9f1e27d919a6ae13ed3fb292744f76ec3b | Mismos application_id/vacancy_id/client_id; RLS por aplicación. No se exportan notas/evaluaciones desde 02. Flags de entrevistas/assessment y su consentimiento se conservan. |
| 07 | Sin entrega identificada en #463 | Consume IDs, versión y etapa; implementar Hiring Room/ofertas corresponde a 07, no a esta extensión. |
| 09 | #462, b4c73a04002a77395bd5bec5f672847c74fcd77d | Vacantes por cliente, aplicaciones y pipeline_events conservados; RLS más restrictivo. Su flag intelligence y contrato requieren revisión 01/12. |
| 11 | #461, 3f3adba16125ce0f84ccde1ffabdf97128a1ef2f | Captura original crm_create_account intacta. Asignación de scope y seguimiento posteriores autorizados; vacante solo por acción explícita. |

Catálogo exclusivo lib/position-curricula/published.json. program_key es referencia opcional
validada por la API; el campo NO publica ni activa programas. SQL no copia el catálogo ni crea posiciones Prisma.

## Hallazgos compartidos que 01/12 debe revisar

El RPC de foundation compara expected_version con <>: se reprodujo que SQL NULL salta esa comparación (executed/shared-contract-finding.json).
02 lo rechaza antes de invocar; su RPC de vacantes también lo rechaza en SQL. Se propone que 01
valide NULL/entero positivo en talent_move_application_v1 y añada prueba, sin cambiar ese archivo aquí.
Foundation también permite DML directo de stage/last_request_id: el trigger conserva máquina de estados,
pero CAS/idempotencia son garantías del RPC, no de cualquier UPDATE directo. Acordar el privilegio
final con todos los frentes antes de certificar. No se declara resuelto ese contrato por una validación UI. El parche foundation-hardening.patch se probó en una copia SQL en memoria: rechaza NULL/cero/negativos y conserva transición/replay/conflicto. No está aplicado a los archivos compartidos.

## Adopción

Revisar la extensión, generar migración+rollback por el propietario 01/12 y versionar el contrato.
Preflight exige CRM con RLS, foundation y vacantes existentes reconciliadas a draft; aborta con
publicaciones previas no revisadas. Clientes legacy sin binding quedan fuera del nuevo alcance
hasta backfill aprobado; no inventar referencias. Revisar default privileges, advisors y baseline real.
Ejecutar Nara si está disponible; las suites de esta entrega son independientes y no requieren Nara.
Mantener configuración OFF hasta completar escenarios aplicables de capabilities.json.

Rollback solo QA desechable. Preserva entidades fundacionales/CRM; elimina datos de extensión.
Quitar las políticas aditivas restaura el alcance más amplio original: no hacerlo en producción
ni como supuesto kill switch. Sin migraciones remotas, merge a main o despliegues en esta entrega.
