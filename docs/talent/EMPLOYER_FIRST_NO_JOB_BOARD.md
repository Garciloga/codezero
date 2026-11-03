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

## Ampliación de implementación · proceso privado de candidatos

La rama agrega `supabase/manual/20261103_talent_employer_candidate_links.sql`,
`supabase/manual/20261103_talent_employer_transactional_events.sql` y
`supabase/manual/20261103_talent_employer_quote_finance.sql`. Estas migraciones
**se aplicaron a QA**, no a producción.

- El propietario, desde `/admin/crm/talent`, selecciona personas que **él** obtuvo
  legalmente en su Talent Network y que mantienen permisos de `contact` y
  `talent_pool`. No se importan candidatos al sistema mediante registro espontáneo.
- Se crea invitación por caso empresarial. Token aleatorio de 192 bits, hash único
  SHA-256 en base de datos y caducidad de 14 días. El propietario copia el enlace y
  lo entrega personalmente; **ningún correo sale automáticamente**.
- El candidato con cuenta verificada y correo que coincide con el hash previamente
  autorizado ve una página en `/talent/consentimiento?token=...`.
  Debe aceptar expresamente el tratamiento y la presentación a **esa empresa y puesto**;
  puede rechazar o retirar su autorización con el mismo enlace.
- El propietario puede publicar el perfil desde el CRM solo después de la aceptación.
  La empresa recibe exclusivamente `display_name` y `skills` de candidatos
  cuyo permiso particular sigue aceptado y publicado, y cuyo consentimiento general
  de Talent Network sigue vigente. **Cada consulta vuelve a validar los permisos**.
  El candidato puede retirar el consentimiento, ocultándose el perfil incluso si el
  propietario no actualizó la página.
- El historial `talent_employer_candidate_events` y
  `talent_employer_request_events` lo generan triggers PostgreSQL **dentro de la
  misma transacción** que cambia el estado; no dependen de una segunda inserción
  que pudiera fallar.
- La cotización registra honorarios positivos en centavos, moneda MXN o USD,
  modelo fijo/éxito/anticipo/mixto y condiciones. Son cantidades propuestas
  **antes de impuestos**, NO un cobro, depósito, CFDI o factura confirmada.

### Nuevos controles técnicos
- Los cuatro registros privados mantienen RLS y ninguna concesión directa de
  SELECT/INSERT a `anon` o `authenticated`.
- `app/api/admin/crm/talent/candidates/route.ts` exige sesión de staff propietario,
  protege origen, limita solicitudes, verifica la solicitud y consentimiento antes
  de invitar/publicar.
- `app/api/talent/consentimiento/route.ts` exige usuario con correo confirmado
  que corresponde exactamente al hash del candidato; una cuenta ajena no puede
  aceptar, leer ni revocar el permiso.
- Todas las rutas se gestionan del lado servidor con `service_role` sin exponer
  llaves de servicio al navegador.

### E2E pendiente de ejecución real
El escenario `tests/talent-employer-qa/e2e.spec.mjs` se amplió:
empresa crea encargo → propietario cotiza → empresa acepta →
propietario inicia búsqueda → genera invitación →
candidato verificado autoriza → propietario publica →
empresa ve shortlist → candidato retira →
empresa deja de verla → outsider no accede.

Las credenciales QA adicionales son
`TALENT_EMPLOYER_E2E_CANDIDATE_STATE` (secreto) y
`TALENT_EMPLOYER_E2E_CANDIDATE_ID` (variable), además de las tres
sesiones ya indicadas y URL QA compatible con el PR.

Este escenario **no se ha podido certificar PASS**. La infraestructura
GitHub Actions está reportando fallos sin registros accesibles; la QA de
seguridad de tablas se comprobó directamente, pero NO sustituye el E2E.
No fusionar, no desplegar.

### Fuera del alcance todavía
La asociación automática a rubricas Talent05 / roleplays Talent06,
la oferta Talent07, firma contractual, envío de correo, generación de
Checkout/Stripe Invoice, pagos reales, conciliación del IVA y éxito
comercial se deben integrar y probar antes de declarar el circuito completo.
No basta con tener campos de cotización.

## Avance: evaluación, entrevistas, roleplays y facturación con Stripe TEST (03/11/2026)

### Puente de evidencias
`supabase/manual/20261103_talent_employer_evidence_bridge.sql` añade la identidad
verificada del candidato (`consented_by`) y una autorización independiente para
compartir evidencias, más un expediente `talent_employer_case_evidence`.
El propietario puede registrar una observación manual, o vincular una revisión
**Talent05 human_validated**, un caso sintético **Talent06 revisado**, o una entrevista
nativa completada. La vinculación nativa comprueba `organization_id`,
`talent_candidate_profiles.user_id=consented_by`, `talent_applications.candidate_id`,
la posición de la rúbrica y el artefacto fuente; no basta con proporcionar IDs.

Ningún expediente se comparte automáticamente: el candidato acepta aparte
`grant_evidence`, el propietario pulsa compartir, y el servidor verifica
`share_approved`, consentimiento específico, consentimiento general vigente y
publicación de la shortlist **en cada lectura**. Rechazo, supresión o revocación
retiran la visualización. La empresa solo recibe la síntesis profesional y su
procedencia, nunca respuestas originales, transcripciones, CV, correo o teléfono.
Los roleplays se etiquetan como simulaciones sintéticas revisadas, no evidencia
predictiva de desempeño ni decisión automática de contratación.

### Factura Stripe Tax de prueba
`supabase/manual/20261103_talent_employer_stripe_tax_qa.sql` y
`supabase/manual/20261103_talent_employer_test_invoice_webhook_rpc.sql`
guardan operaciones de prueba y conciliación transaccional idempotente.

- Únicamente propietario autenticado, en QA/preview, con
  `TALENT_EMPLOYER_STRIPE_QA_ENABLED=1` y una clave `STRIPE_TEST_SECRET_KEY`
  puede preparar la factura tras aceptación expresa de la propuesta.
- El propietario introduce correo y domicilio de facturación de prueba (México).
  El sistema consulta Stripe Tax: requiere ajustes activos y registro fiscal MX.
- Se crea un borrador `send_invoice`, `auto_advance:false`,
  `automatic_tax:{enabled:true}`, con línea de servicio
  `tax_behavior:'exclusive'`. La factura no se finaliza sin segunda acción.
- Finalizar exige subtotal correcto y cálculo Stripe Tax `complete`; el sistema
  usa el total y el impuesto reportados por Stripe, **nunca un IVA fijo**.
- La empresa accede únicamente a su propia factura test mediante un redirect
  validado contra `invoice.stripe.com` tras volver a verificar IDs y total.
- `/api/talent/stripe-qa/employer/webhook` verifica firma con
  `TALENT_EMPLOYER_STRIPE_QA_WEBHOOK_SECRET`, obtiene la factura directamente
  de Stripe TEST, comprueba cliente, empresa, importe y cálculo de impuesto y
  aplica el evento transaccional al registro de QA.
- Los estados `paid`, `open`, `void` etc. corresponden solo a **sandbox**;
  no son ingresos, facturas fiscales ni depósitos de producción.
- El flujo live sigue **desactivado** hasta certificación E2E, configuración de
  obligaciones fiscales, integración con conciliación contable y aprobación
  de su ruta independiente.

### Pruebas y pendientes
`tests/talent-employer-evidence-billing.test.mjs` verifica reglas estáticas
del puente, autorización y Stripe. El E2E autenticado extendido comprueba
la aceptación/revocación granular de evidencias. Ninguna prueba está
certificada PASS del último commit. Las integraciones nativas necesitan
fixtures con identidades reales de QA enlazadas al candidato autorizado.

**E2E obligatorias antes de merge/deploy:** privacidad y aislamiento entre
empresas, identidad nativa correcta, revisión humana Talent05, simulación
Talent06, entrevista completada, aceptación/revocación granular,
Stripe TEST Tax completo, invoice paid/failed/refunded/void, idempotencia,
y conciliación del CRM/contabilidad. No desplegar automáticamente con
simples pruebas de contrato.

## Endurecimiento del 03/11 · QA E2E autónoma, no producción

Se corrigieron errores de compilación detectados por un build **real de Vercel preview**
(`tokenOk` debe estrechar `unknown` a `string`; el total de factura sin IVA
de Stripe puede ser `null`). El preview queda bajo una rama privada y
credenciales **específicas del proyecto Supabase QA**.

El entorno de Stripe TEST está ahora habilitado únicamente si se cumplen
simultáneamente el entorno Vercel `preview`/desarrollo local, bandera
`TALENT_EMPLOYER_STRIPE_QA_ENABLED=1`, entorno `sandbox/qa`, URL y ref
exactos del proyecto QA `lfbviwinvgcydgcpfezp` y clave `sk_test_...` o
`rk_test_...`. Nunca utilizar credenciales Stripe live o datos productivos.

La vinculación a evidencias de Talent05/Talent06 requiere propósito específico
`reuse_assessment` en Talent Network y posición nativa comprobada contra
el catálogo contratado. Se corrigió además la redirección después de
iniciar sesión a `/talent/consentimiento?token=...` para que la persona no
pierda su invitación privada.

La nueva migración `20261103_talent_employer_evidence_consent_audit.sql`
registra la autorización y retirada de evidencias, y despublica **en la misma
transacción** todos los resúmenes compartidos cuando se revoca el permiso o
se oculta el candidato. Volver a consentir NO republica evidencias previas;
el propietario debe aprobarlas otra vez.

### Datos E2E sintéticos y aislados

QA no tenía solicitudes, candidatos, runs Talent05, evaluaciones ni entrevistas;
por lo tanto, la suite anterior no contaba con fixtures completos. Se añadió
`scripts/qa/talent-employer-e2e-bootstrap.mjs`, capaz de generar
cuentas sintéticas separadas (owner QA, empresa QA, candidato QA y outsider QA),
una organización QA, origen/consentimientos Talent Network, y una solicitud
de cobro de prueba expresamente marcada como sandbox. El script inicia
sesiones contra `/api/auth/login`, crea estados de navegador en archivos
temporales privados y entrega un manifiesto de rutas a Playwright; no imprime
contraseñas ni tokens y no publica esos archivos como artifacts.

Para activarlo en GitHub Actions deben existir las variables
`TALENT_EMPLOYER_QA_APPROVED=1`,
`TALENT_EMPLOYER_E2E_AUTO_FIXTURES=1`,
`TALENT_EMPLOYER_QA_BASE_URL` (preview correcto y actualizado),
`TALENT_EMPLOYER_E2E_STRIPE_QA=1`, y los secretos
`TALENT_EMPLOYER_QA_SUPABASE_SECRET_KEY`,
`TALENT_EMPLOYER_QA_CONTACT_PEPPER` (idéntico al de Vercel QA) y,
si la preview está protegida, `TALENT_EMPLOYER_QA_VERCEL_BYPASS`.
Nunca usar un service key productivo en estos campos.

La ejecución comprueba también el SHA del preview; si no coincide con el
SHA real del PR no se inicia la prueba de aceptación.
Los usuarios creados son completamente sintéticos, pero deben purgarse
del entorno QA con un procedimiento validado tras las pruebas; no copiar
nada de QA a producción.

**Sin GitHub Actions funcionando (jobs reportados sin pasos ni logs), o
sin los secretos QA requeridos, el E2E real sigue BLOCKED.** Ni un
build Vercel ni tests estáticos pueden sustituir la evidencia Playwright
o la validación de pagos emitidos en Stripe TEST.


## Extensión funcional del servicio 360° (03/11/2026, PR #487)

**Este apartado sustituye las listas históricas de funciones "fuera del alcance" anteriores en lo que se refiere a los cambios aquí descritos.** El código está implementado en el PR draft. No equivale a despliegue certificado ni a cobros live.

### Operación comercial, candidatos y ofertas
- Continúan activos los módulos de búsqueda privada dirigida exclusivamente por el propietario, pipeline por candidato, notas/actividades y próximos pasos, feedback de la empresa, ofertas, contrataciones, onboarding, garantía de reemplazo y eventos de seguimiento.
- Migración `supabase/manual/20261103_talent_employer_candidate_offer_acceptance.sql`: un candidato invitado con cuenta y consentimiento verificados puede **aceptar o rechazar** ofertas previamente autorizadas por el representante empresarial desde `/talent/consentimiento?token=...`. Se guarda actor, fecha y huella SHA-256 de los términos. Un trigger de base de datos prohíbe registrar contrataciones que no tengan aceptación del candidato. No sustituye un contrato laboral ni una firma electrónica avanzada.

### Evaluación dentro del expediente, sin enlazar evidencias manualmente
- Migración `supabase/manual/20261103_talent_employer_case_sessions.sql`: sesiones privadas `interview`, `assessment` y `roleplay` con guion, criterios, planificación y registro del resultado humano (0-100). Solo el propietario puede preparar, iniciar, cancelar o finalizar sesiones desde `/admin/crm/talent/operaciones?case=...`.
- Al finalizar, la RPC `talent_employer_finish_case_session` crea **atómicamente** un resumen en `talent_employer_case_evidence`, asociado al mismo encargo y candidato. `share_approved=false` por defecto: la empresa no ve el resultado hasta que el candidato concede consentimiento específico de evidencias y el propietario aprueba compartirlo.
- Alcance real: gestor de entrevistas/roleplays **conducidos por Garciloga y evaluados por una persona**, no simulador conversacional automático ni generador/ejecutor autónomo de Talent05/Talent06. La ejecución profunda y directa de los motores nativos Talent05/06 desde el mismo expediente sigue pendiente de desarrollo.

### Contrato de servicio y anticipo/éxito
- Migración `supabase/manual/20261103_talent_employer_service_agreements.sql`: versiones inmutables de condiciones B2B con instantánea de importe, moneda, modelo, texto contractual, SHA-256 y aprobación/rechazo explícitos del comprador autorizado. El propietario redacta cada versión en el CRM; si el comprador rechaza puede proponer otra. No se sustituye silenciosamente una versión aceptada.
- La ruta de Finanzas rechaza preparar/finalizar/enviar/anular facturas Stripe si la última versión contractual no está aceptada o si sus honorarios no coinciden con la última cotización. Los hitos de anticipo/entrega/contratación siguen bajo control del propietario; no se cobra automáticamente al aceptar.
- El módulo Stripe de hitos TEST/LIVE y webhook firmado/idempotente del PR previo continúa operando bajo sus banderas. **La capacidad de código LIVE no es habilitación de Stripe LIVE ni validación fiscal, de CFDI o de conciliación bancaria real.** Antes de activar cobros hay que configurar y validar llaves/live tax/webhook/contabilidad en el entorno correcto y revisar términos fiscales/contractuales reales.

### Estado de migraciones y liberación
- **QA Supabase** `lfbviwinvgcydgcpfezp`: las 3 migraciones anteriores se aplicaron el 03/11/2026. Comprobado que tablas de sesiones, acuerdos y ofertas tienen RLS y que ni `anon` ni `authenticated` reciben SELECT directo.
- **Producción Supabase**: ninguna de estas tres migraciones ha sido aplicada. El PR #487 permanece DRAFT y fuera de producción.
- Orden de dependencias: `20261103_talent_employer_requests_v1.sql` → candidate links → evidence bridge → operations end-to-end → **candidate offer acceptance** → **case sessions** → **service agreements**. Deben existir las tablas auxiliares de historial y consentimiento previamente creadas por el PR.
- Para cierre funcional integral aún se requiere el motor de evaluación nativo dentro de la mesa, política de servicio legal/fiscal validada, flujo live con conciliación de pagos verificada, estados finales de cierre de vacante y resultados comerciales consolidados. Separadamente, compilar el SHA exacto, ejecutar QA/E2E autenticadas y migrar a producción para liberar. Sin evidencia de ejecución no declarar PASS.


## Integración nativa Talent05 / Talent06 y conciliación fiscal (ampliación posterior del 03/11/2026)

### Evaluaciones oficiales dentro de la carpeta B2B
Se incorporó `app/api/admin/crm/talent/native/route.ts` y el estudio `case-native-studio.tsx` dentro de sesiones de `/admin/crm/talent/operaciones`. La API solo acepta al propietario autenticado, rechazo de soporte delegado, origen confiable, estado activo del encargo y sesión, consentimiento vigente y publicación autorizada. Nunca crea `talent_applications` ni vacantes públicas.

- **Talent05:** usa `officialTemplate`, `validateReview` y `report` del motor oficial sobre el `position_key` del encargo. Presenta todas las preguntas, competencias observables, cuatro anclas y pesos; exige calificaciones y justificación humana para la totalidad de los criterios antes de completar.
- **Talent06:** reutiliza `startSimulation`, `decideSimulation`, `simulationView` y `reviewedReport` del motor de decisiones; las escenas ficticias se amplían a las nueve posiciones publicadas. Cada decisión cambia el escenario posterior y queda en una sesión privada con revisión humana, sin inferir capacidad laboral futura.
- La nueva migración `20261103_talent_employer_case_native_engines.sql` guarda estado, versión optimista, motor, artefacto detallado y huella de integridad. La función `talent_employer_finish_native_session` genera y vincula de forma atómica la evidencia en la misma transacción, con origen `case_talent05` o `case_talent06`. Se comparte solo mediante el flujo específico de consentimiento y aprobación ya disponible; no se publican respuestas, notas ni transcripciones.
- Los artefactos `case_talent05` y `case_talent06` son **nativos del nuevo expediente de contratación**, no suplantan registros de `talent05_runs` o `talent_assessments` antiguos de vacantes. Es una integración real de motores sin dependencias de la bolsa de empleo.
- El sistema también conserva la alternativa de sesiones humanas libres sin motor para entrevistas y casos no estandarizados.

### Contratos y conformidad
Las versiones comerciales conservan precio, condiciones y hash SHA-256 de la versión exacta. Se añadió descarga de constancia electrónica desde la cuenta empresarial, con actor autenticado, fecha y contenido versionado. Este acuse **no** es una firma electrónica certificada ni un CFDI. Antes de usarlo como contrato formal para un cliente real debe revisarlo el asesor legal y definir los campos fiscales/las cláusulas necesarios.

### Stripe LIVE, impuestos y conciliación por expediente
- Confirmación de lectura, 03/11/2026: la cuenta Stripe conectada muestra **Tax settings ACTIVE** y una inscripción fiscal activa para MX. Esto no prueba obligaciones SAT/CFDI cumplidas.
- Se agregó `20261103_talent_employer_finance_ledger.sql`: una vista de conciliación derivada de facturas Stripe, solo para el propietario y `service_role`, segregada por `mode` TEST/LIVE y `currency` MXN/USD. Muestra gross/net/IVA según Stripe, devoluciones y saldos pendientes, sin convertir monedas ni duplicar ingresos contables.
- La ruta `/api/admin/crm/talent/finance/export?mode=live|test` permite CSV en Finanzas; debe preservarse su aislamiento. Las rutas web y el webhook firmado son autoritativos para confirmar `invoice.paid`; los anticipos y honorarios por éxito siguen sujetos a hitos manualmente aprobados.
- Se añadió acción `reconcile`: el propietario consulta la factura directamente en Stripe, valida importe, cliente, empresa, estado, impuestos y `livemode`, y registra el nuevo resultado como evento idempotente. La acción **no realiza pagos**. No afirma reembolsos no documentados; los reembolsos y disputas dependen de webhooks y revisión.
- El habilitador LIVE requiere además `TALENT_EMPLOYER_LEGAL_APPROVED=1`, `TALENT_EMPLOYER_FINANCE_APPROVED=1` y `TALENT_EMPLOYER_SERVICE_WEBHOOK_LIVE_SECRET` configurado, además de las banderas anteriores. **No habilitar estas variables automáticamente**.
- Bloqueo de infraestructura: el webhook LIVE de Stripe existente apunta a `https://garciloga.com/api/stripe/webhook` para suscripciones. Todavía no existe endpoint LIVE registrado para `/api/talent/employer-service/stripe-live/webhook`; debe crearse solo después de liberar y validar la ruta y colocar el secreto firmado sin exponerlo.
- Las facturas de Stripe no sustituyen CFDI; se requiere proceso fiscal con timbrado conforme al régimen aplicable, R.F.C. y uso CFDI del cliente antes de operación comercial formal.

### Ambiente y validación
- Las migraciones `20261103_talent_employer_case_native_engines.sql` y `20261103_talent_employer_finance_ledger.sql` se aplicaron y comprobaron en **Supabase QA** `lfbviwinvgcydgcpfezp`; ambas mantienen privilegios de tablas/vista y RPC privados.
- El PR #487 continúa DRAFT. Se añadió el test estático de contrato `tests/talent-employer-360.test.mjs` y amplió el workflow. Un test estático no sustituye una E2E autenticada.
- No se aplicaron estas dos migraciones en producción, no se activó Stripe LIVE, no se envió factura real ni se realizó ningún cobro.
- Faltan: certificar compilación y recorrido E2E del SHA exacto (roles owner/empresa/candidato/externo, revisiones y simulaciones, revocación, anticipo, success fee, webhook paid/refund/dispute), verificar activación legal/fiscal, confirmar webhook LIVE específico y preparar un release separado de producción.


### Cierre del encargo y resultado empresarial
- Migración `20261103_talent_employer_case_closure.sql` aplicada en Supabase QA. Cuando el propietario cierra una solicitud desde la bandeja de Talent, debe indicar si se cubrieron todas las plazas, parcialmente, ninguna, o si se entregaron evaluaciones, junto con un acta privada. Un trigger valida los contratados de la solicitud y que no haya ofertas pendientes, y exige evidencia compartida para un cierre basado en evaluaciones. No crea contratación ni pago automáticamente.
- En la vista empresarial, el cierre muestra un resultado descriptivo y fecha; los compromisos de garantías y facturación subsisten después del cierre.
- Las pruebas de contrato revisan el trigger de cierre y la respuesta filtrada por organización. Sin pruebas integrales de los cuatro roles y CI del SHA exacto, esta funcionalidad no se considera certificada.
