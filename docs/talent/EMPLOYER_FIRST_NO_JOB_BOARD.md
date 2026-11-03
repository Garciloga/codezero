# Garciloga Talent — servicio B2B de headhunting, sin bolsa de empleo
Actualización: 3 de noviembre de 2026. Alcance PR #487.

## Decisión comercial
Garciloga Talent vende **headhunting gestionado por el propietario de Garciloga**. No hay búsqueda de empleo, postulaciones voluntarias ni directorios de personas. La empresa selecciona posiciones del catálogo oficial `lib/position-curricula/published.json` y paga por el servicio pactado; ningún candidato puede ser consultado sin consentimiento específico.

## Circuito empresarial implementado
1. Responsable empresarial `owner/admin` con membresía activa entra a `/talent/empresa` y selecciona su organización. No necesita rol Talent `recruiter`, cuenta interna `talent_clients` ni permiso CRM `can_operate`.
2. En `/talent/empresa/[organizationId]` selecciona una posición publicada, cantidad de contrataciones, requisitos, competencias y criterios. `POST /api/talent/empresa/[organizationId]/requests` crea el encargo comercial privado idempotente en estado `requested`. Sin ofertas, salarios, personas ni cobros automáticos.
3. El propietario recibe todas las solicitudes en `/admin/crm/talent`, enlazada desde el CRM; revisa brief, origen, empresa y responsable, prepara y registra su propuesta de honorarios y condiciones. Solo `profiles.role=owner` puede acceder.
4. La empresa ve la propuesta en su historial y la **acepta expresamente** mediante `accept_quote` con sesión empresarial verificada. La transición `quoted -> approved` no está disponible para el propietario; el consentimiento queda auditado mediante `talent_employer_request_events`.
5. Únicamente después de aceptación el propietario puede cambiar a `in_progress` e iniciar sourcing manual y entrevistas. La red de sourcing `/admin/talent/sourcing` y su API están restringidas al propietario.
6. Cada candidato se invita personalmente al proceso privado con controles de datos y finalidades; no existe registro voluntario, directorio ni postulaciones abiertas. Solo tras consentimiento específico se comparte shortlist en Hiring Room.
7. Owner avanza el encargo hasta `shortlist_ready` y `completed`. El estado y las condiciones comerciales se muestran a la empresa. El CRM es la bandeja del proceso comercial, no un listado de candidatos.

## Base de datos y controles
`supabase/manual/20261103_talent_employer_requests_v1.sql` crea `talent_employer_requests` y `talent_employer_request_events`, con RLS y privilegios `anon/authenticated` revocados. La Data API del cliente **no** puede leer ni escribir tablas directamente; Next.js autentica y verifica rol/membresía/organización activa en cada petición y usa `service_role` únicamente en servidor. El identificador de intento es único por empresa + usuario + solicitud; hay huella de payload, límites y validación de catálogo. El propietario puede visualizar solicitudes de todas las empresas; la empresa solo las suyas. Los datos de candidatos no existen en estas tablas.

La migración se aplicó en **Supabase QA** el 3/11/2026 y se verificó la creación de tablas con RLS; **no está aplicada en producción**. Las notas, ofertas y consentimiento de candidatos de procesos históricos permanecen intactos. La política complementaria `supabase/manual/20261103_talent_job_board_shutdown.sql` retira el antiguo RPC de postulación abierta y protege el acceso a proyecciones; no debe aplicar a producción hasta el E2E de regresión.

## Alcance pendiente / no prometido
- La contratación, facturación, cobro de anticipo, hitos, IVA y conciliación Stripe **no** quedan automatizados por este PR; se acuerdan fuera del formulario y se registrarán mediante los módulos comerciales certificados.
- La aceptación comercial es registro de conformidad con propuesta, no prueba de cobro o contrato firmado digitalmente.
- No se crearon compradores ni candidatos reales ni se enviaron correos automáticamente.
- El proceso de invitación privada/candidato y aislamiento de otras organizaciones requiere E2E real con sesiones QA.

## Certificación obligatoria
- `node --test tests/talent-employer-first.test.mjs`: regresión estática.
- `npx playwright test --config=playwright.talent-employer.config.mjs`: E2E real en QA (empresa, owner, outsider), **falla de forma explícita sin variables y estados de sesión**. Debe constar PASS verificable del run, no solo que el workflow existe.
- En CI, `.github/workflows/talent-employer-qa.yml` ejecuta typecheck, regresión y E2E autenticado. Se requieren `TALENT_EMPLOYER_QA_APPROVED=1`, `TALENT_EMPLOYER_QA_BASE_URL` y `TALENT_EMPLOYER_E2E_ORG_ID` en variables, y tres estados de sesión secretos `TALENT_EMPLOYER_E2E_COMPANY_STATE`, `_OWNER_STATE`, `_OUTSIDER_STATE` en QA.
- Aparte de este E2E, correr los escenarios de invitación/consentimiento/revocación, RBAC, compartición de shortlist y cierre de la bolsa laboral. Sin PASS, mantener PR sin fusionar ni desplegar.
