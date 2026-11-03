# Frente 02 — propuesta aditiva para 01/12

Estado: PROPUESTA, NO ADOPTADA, NO MIGRADA. Contrato base intacto: 1.0.0.
No habilitar el frente con este documento ni con las pruebas unitarias.

## Base y hallazgos que impiden completar el flujo

Base propuesta para revisión: `integration/garciloga-talent` en
`1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`, que conserva #455
`7cded714d9df9e1c1fc1682ddff297ede9ee14ae`.
No se negoció ni se cambió esa base con otros responsables; esta entrega la propone mediante PR.

El CRM reutilizable es `crm_accounts`, `crm_contacts`, `crm_activities` y sus RPC
`crm_create_account`, `crm_move_stage`, `crm_add_note`; política comercial en `lib/crm.ts`.
La migración `20261021120000_operations_crm_seats_retention_beta.sql` revoca a
authenticated todo acceso CRM. Las lecturas CRM de este frente NO pueden usar el
cliente privilegiado como alternativa. La fundación no tiene referencias CRM, Architect,
aprobaciones, autorización por cliente ni historial general de operaciones.

`talent_vacancies` permite insertar/actualizar `open` a owner/recruiter directamente.
Por tanto denegar publicación en un servicio NO prueba una prohibición en base de datos.
El servicio entregado deniega publicar y no está conectado a rutas; la protección contra
escrituras directas sigue BLOCKED hasta adoptar y ejecutar los guards siguientes.

## Entidades y restricciones propuestas

Son nuevas tablas/índices/triggers; no renombrar ni sustituir entidades del contrato 1.0.0.
La migración final, rollback, bump de contrato y pruebas SQL pertenecen a 01/12.

| Tabla propuesta | Claves y restricciones exigidas |
| --- | --- |
| `talent_crm_links` | PK `(organization_id, client_id)`; FK al cliente compuesto; `crm_account_id` y `crm_contact_id` explícitos; contacto opcional, pero si existe debe pertenecer a la cuenta; cuenta/cliente no se reasignan sin proceso auditable. UNIQUE `(organization_id, crm_account_id)` evita duplicar el mismo cliente. |
| `talent_crm_account_scopes` | Cuenta CRM → organización operativa y autorización de cliente, aprobada por staff verificado y owner empresarial legítimo. No inferirla del correo/dominio o de `crm_accounts.organization_id`, que puede ser null o representar la empresa compradora. Una cuenta no se puede copiar a dos tenants por conveniencia. |
| `talent_client_access` | `(organization_id, client_id, user_id)` con FK a membresía activa; capacidades específicas `operate`, `authorize_publication`, `crm_followup`; vigencia y revocación. Ningún valor por defecto otorga acceso. No cambia roles compartidos. |
| `talent_vacancy_briefs` | FK compuesto a vacante Y cliente verificado contra vacante; `vacancy_version`, requisitos, competencias, responsabilidades, criterios observables, responsable, fecha, autor. Inmutable por versión. Arrays de 1–40 textos de 1–500 caracteres. |
| `talent_vacancy_reviews` | FK a versión exacta de brief; revisión append-only, autor verificado, decisión y motivo. No se usa un boolean enviado por navegador como autorización. |
| `talent_publication_authorizations` | Vacante/cliente/tenant/versión exacta + autor autorizado, evidencia verificable, fecha, revocación; append-only. Revalidar permiso vigente del autorizador y revisión aprobada al publicar. Una edición invalida la aprobación previa. |
| `talent_operations_events` | Tenant, cliente, entidad, versión, actor derivado de sesión, acción, fecha y request_id; sin notas sensibles de candidato ni SQL crudo. Append-only, sin INSERT directo de authenticated. |
| `talent_operations_requests` | UNIQUE `(organization_id, actor_id, request_id)`; hash canónico de acción/cliente/entidad/versión/payload y resultado. Replay idéntico devuelve resultado; distinto payload da conflicto. No reemplaza el contrato de movimientos de postulaciones. |

Todas las FKs internas incluyen organización; toda relación cliente/vacante valida ambos.
Índices sobre FKs, alcance cliente, responsable y fecha de seguimiento. No cascadear CRM
para borrar Talent ni viceversa. Contactos no son candidatos y nunca reciben consentimiento implícito.

## Roles: correspondencia explícita

| Persona | Acceso exigido |
| --- | --- |
| Personal Garciloga con perfil platform owner/admin | No equivale a Talent owner. Necesita membresía y rol Talent recruiter provisionados por flujo autorizado; además alcance explícito a cliente. |
| Operador Garciloga | `recruiter` existente + alcance cliente; no puede autorizar publicación por ese solo rol. |
| Reclutador empresarial | Membresía y `recruiter` existentes + alcance de su cliente. |
| Hiring manager | `hiring_manager` y vacantes asignadas; acceso de lectura del contrato, no movimiento ni publicación. |
| Autorizador empresarial | Capacidad explícita por cliente y vigente; no inventar un rol compartido ni promover a owner. |
| Reclutador externo | Denegado hasta contrato de delegación/consentimiento adoptado; no equiparar a recruiter interno. |
| Candidato | Identidad enlazada por frente 04; sin CRM, notas internas o publicación. |

Hoy el contrato da owner/recruiter acceso a todos los clientes del tenant. Una capa de UI
no puede estrechar por sí sola ese RLS. 01/12 debe reconciliar el acceso por cliente para
TODOS los consumidores antes de considerar PASS aislamiento empresarial interno.

## RPC y transacciones propuestas

RPC `SECURITY INVOKER`, `search_path=''`, EXECUTE revocado a PUBLIC/anon.
Usuario verificado, RLS y permisos vivos en cada llamada; no aceptar `p_actor` del navegador.
La política CRM debe permitir únicamente columnas/filas ligadas al alcance aprobado.
No conceder lectura CRM general ni crear SECURITY DEFINER para sortear este bloqueo.

1. `talent_link_crm_client_v1(org, client, account, contact, request)` valida cuenta/contacto,
   alcance aprobado y cliente. Alta opcional de cliente debe ser atómica con el vínculo;
   si la cuenta ya está vinculada devuelve el cliente existente. No crear oportunidades paralelas.
2. `talent_save_vacancy_brief_v1(org, client, vacancy, expected_version, draft, brief, request)`
   bloquea fila, CAS, inserta versión de brief y auditoría; siempre conserva `draft` al editar.
   Si ya publicada, un cambio requiere retirar publicación y nueva revisión de forma atómica.
3. `talent_review_vacancy_v1(...)` registra revisión; `talent_authorize_publication_v1(...)`
   exige capacidad empresarial específica y evidencia. Workflow de sidecar:
   borrador → revisión → autorizado → publicado → cerrado. Estados base siguen
   `draft` hasta publicación, `open` al publicar, `filled`/`cancelled` al cerrar.
4. `talent_publish_vacancy_v1(...)` bloquea vacante y autorización, verifica versión,
   organización/cliente, revisión, autorización no revocada y permiso vivo, y actualiza estado
   con evento en la misma transacción. Un trigger antes de INSERT/UPDATE de `talent_vacancies`
   exige esa misma autorización para cualquier `open`/`on_hold`; no confiar en una variable
   de sesión que un cliente SQL pueda fijar. Edición directa de una vacante publicada debe
   invalidar/retirar su publicación antes de incrementar versión, sin ventana pública intermedia.
5. `talent_attach_application_v1(...)` vincula candidato existente con vacante abierta del
   cliente, con bloqueo/validación atómicos. Mantiene el índice único de postulación activa.
   No crea candidato, claim, consentimiento, oferta ni cobro. El adaptador actual usa INSERT
   del contrato y necesita este guard SQL antes de certificar la carrera cierre/postulación.
6. Movimientos: conservar exclusivamente `talent_move_application_v1` y `moveApplication`.
   Su replay solo cubre el último request_id: documentar esa ventana; no prometer deduplicación
   histórica ilimitada. No introducir una segunda máquina de etapas.
7. Seguimiento comercial: continuar `crm_add_note`/actividades y fechas de seguimiento;
   proponer variante invoker con permiso CRM acotado. Un lead #461 continúa como lead CRM.
   Crear cliente/vacante requiere acción humana separada, scope y request; no altera automáticamente
   `crm_accounts.stage`, candidatos, consentimientos o facturación.

## Consumidores y dependencias verificadas

| Frente | Contrato existente que se conserva / enlace pendiente |
| --- | --- |
| 03 — #456 `788979f…` | Identidades `talent_network_*` y hashes con pepper separados de `talent_candidates`. Falta puente de identidad aprobado; no convertir hashes en candidatos nuevos automáticamente. |
| 04 — #457 `5cf6548…` | `talent_candidate_profiles.candidate_id`, aplicaciones y vista/tabla propuesta `talent_candidate_vacancies` con `published`, descripción, ubicación, modalidad, skills. La publicación debe actualizar esa proyección atómicamente desde la autorización; no habrá un segundo botón independiente. |
| 05 — #459 `e91f1b9…` | Consume `application_id`, candidato/vacante originales y RLS; `assessmentContext` requiere flags assessments e interviews. Brief/rúbrica no se copian sin versión/procedencia. Evaluaciones y exports siguen su consentimiento; este frente no los expone. |
| 07 | Sin PR localizado en inventario #463/consulta de ramas Talent. Se ofrece application_id/vacancy_id/client_id/version/stage; no inventar ofertas, comité o autorizaciones de exportación en este frente. |
| 09 — #462 `b4c73a0…` | Consulta vacantes por organización/cliente, aplicaciones por vacante y pipeline_events por aplicación. Mantener estados, IDs, openings, salarios y timestamps. No transferir CRM PII o evaluaciones. Su flag intelligence requiere reconciliación por 01/12. |
| 11 — #461 `3f3adba…` | `saveCommercialLead` usa `crm_create_account` para cuenta/contacto/actividad y nada de Talent. Mantener esa captura; alcance empresarial explícito posterior. No editar su web ni intake desde aquí. |

Catálogo público exclusivamente `lib/position-curricula/published.json`; el adaptador
entregado no lee ningún catálogo ni activa posiciones Prisma QA. La UI pendiente debe
consumir el catálogo publicado mediante el patrón existente y no otro inventario.

Flags existentes `talent.core` + `talent.pipeline`, global `TALENT_ENABLED`, kill switch
`TALENT_FLAGS_DISABLED`; todo OFF por defecto. Nuevas capacidades/permisos requieren revisión
y bump. No añadir flags desconocidos silenciosamente al contrato.
