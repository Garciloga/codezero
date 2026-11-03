import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('only owner may operate headhunting sessions, and finished evidence remains private',async()=>{
 const [route,ui,sql]=await Promise.all([
  read('app/api/admin/crm/talent/operations/route.ts'),
  read('app/admin/crm/talent/operaciones/case-sessions.tsx'),
  read('supabase/manual/20261103_talent_employer_case_sessions.sql')
 ]);
 assert.match(route,/staff\.profile\.role!=='owner'/);
 for(const action of ['session_create','session_start','session_finish','session_cancel'])
  assert.match(route,new RegExp(action));
 assert.match(route,/talent_employer_finish_case_session/);
 assert.match(route,/ensureVisible/);
 assert.match(ui,/Concluir y guardar evidencia privada/);
 assert.match(sql,/share_approved\)\s*values[\s\S]*false\)/);
 assert.match(sql,/create or replace function public\.talent_employer_finish_case_session/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.talent_employer_case_sessions from public,anon,authenticated/);
});

test('candidate must accept the exact authorized private offer before hire',async()=>{
 const [privateRoute,privateUi,owner,db]=await Promise.all([
  read('app/api/talent/consentimiento/route.ts'),
  read('app/talent/consentimiento/panel.tsx'),
  read('app/api/admin/crm/talent/operations/route.ts'),
  read('supabase/manual/20261103_talent_employer_candidate_offer_acceptance.sql')
 ]);
 assert.match(privateRoute,/email_hash!==contactHash\(email\)/);
 assert.match(privateRoute,/r\.confirmed!==true/);
 assert.match(privateRoute,/accept_offer/);
 assert.match(privateRoute,/candidate_decision:decision/);
 assert.match(privateRoute,/candidate_terms_digest:termsHash/);
 assert.match(privateUi,/Aceptar oferta/);
 assert.match(privateUi,/Rechazar oferta/);
 assert.match(owner,/TALENT_CANDIDATE_ACCEPTANCE_REQUIRED/);
 assert.match(db,/TALENT_CANDIDATE_ACCEPTANCE_REQUIRED/);
 assert.match(db,/TALENT_ACCEPTED_OFFER_TERMS_IMMUTABLE/);
 assert.match(db,/talent_employer_offer_candidate_audit/);
});

test('commercial service agreement requires explicit employer decision before Stripe invoice',async()=>{
 const [owner,buyer,buyerUi,finance,sql]=await Promise.all([
  read('app/api/admin/crm/talent/operations/route.ts'),
  read('app/api/talent/empresa/[organizationId]/cases/route.ts'),
  read('app/talent/empresa/[organizationId]/case-details.tsx'),
  read('app/api/admin/crm/talent/finance/route.ts'),
  read('supabase/manual/20261103_talent_employer_service_agreements.sql')
 ]);
 assert.match(owner,/agreement_propose/);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(buyer,/employerAccess\(organizationId\)/);
 assert.match(buyer,/accept_agreement/);
 assert.match(buyer,/decline_agreement/);
 assert.match(buyer,/agreement\.terms_sha!==r\.termsSha/);
 assert.match(buyerUi,/Aceptar condiciones de servicio/);
 assert.match(finance,/TALENT_AGREEMENT_ACCEPTANCE_REQUIRED/);
 assert.match(finance,/TALENT_AGREEMENT_QUOTE_CHANGED/);
 assert.match(sql,/TALENT_AGREEMENT_IMMUTABLE/);
 assert.match(sql,/enable row level security/);
});

test('no open job board or unsolicited candidate self-enrollment in new B2B flows',async()=>{
 const paths=[
  'app/api/admin/crm/talent/operations/route.ts',
  'app/admin/crm/talent/operaciones/case-sessions.tsx',
  'app/admin/crm/talent/operaciones/case-agreements.tsx',
  'app/talent/consentimiento/panel.tsx'
 ];
 for(const path of paths){
  const code=await read(path);
  assert.doesNotMatch(code,/talent_candidate_apply_v1|self_opt_in|postularme|registrar postulaci[oó]n/i);
 }
});

test('native Talent05 and Talent06 execute within the owner-only case, without vacancy applications',async()=>{
 const [owner,engine,studio,sql,catalog,rubrics]=await Promise.all([
  read('app/api/admin/crm/talent/operations/route.ts'),
  read('app/api/admin/crm/talent/native/route.ts'),
  read('app/admin/crm/talent/operaciones/case-native-studio.tsx'),
  read('supabase/manual/20261103_talent_employer_case_native_engines.sql'),
  read('lib/talent/simulations/catalog.ts'),
  read('lib/talent/assessment/official-templates.json')
 ]);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(engine,/staff\.profile\.role!=='owner'/);
 assert.match(engine,/officialTemplate\(request\.position_key\)/);
 assert.match(engine,/validateReview/);
 assert.match(engine,/report\(rubric,review\)/);
 assert.match(engine,/startSimulation/);
 assert.match(engine,/decideSimulation/);
 assert.match(engine,/reviewedReport/);
 assert.match(engine,/candidateShareEligible/);
 assert.match(engine,/talent_employer_finish_native_session/);
 assert.match(sql,/source='case_'\|\|p_engine/);
 assert.match(sql,/share_approved=false/);
 assert.match(studio,/Validar rúbrica y terminar sesión Talent05/);
 assert.match(studio,/Iniciar árbol de decisiones Talent06/);
 const official=JSON.parse(rubrics).map(x=>x.program);
 for(const role of official) assert.match(catalog,new RegExp('\\b'+role+': \\{'));
 assert.equal(official.length,9);
 assert.doesNotMatch(engine,/talent_candidate_apply_v1|talent_applications/);
});

test('production Talent billing enforces signed webhook, contract and manual live acceptance',async()=>{
 const [billing,finance,ledger,exportRoute,agreement]=await Promise.all([
  read('lib/talent/employer-commercial-billing.ts'),
  read('app/api/admin/crm/talent/finance/route.ts'),
  read('supabase/manual/20261103_talent_employer_finance_ledger.sql'),
  read('app/api/admin/crm/talent/finance/export/route.ts'),
  read('app/api/talent/empresa/[organizationId]/agreement/route.ts')
 ]);
 assert.match(billing,/TALENT_EMPLOYER_LEGAL_APPROVED/);
 assert.match(billing,/TALENT_EMPLOYER_FINANCE_APPROVED/);
 assert.match(billing,/TALENT_EMPLOYER_SERVICE_WEBHOOK_LIVE_SECRET/);
 assert.match(finance,/TALENT_AGREEMENT_ACCEPTANCE_REQUIRED/);
 assert.match(finance,/action==='reconcile'/);
 assert.match(finance,/TALENT_INVOICE_MISMATCH/);
 assert.match(finance,/talent_employer_apply_invoice_event/);
 assert.match(ledger,/security_invoker=true/);
 assert.match(ledger,/revoke all on public\.talent_employer_finance_ledger from public,anon,authenticated/);
 assert.match(exportRoute,/staff\.profile\.role!=='owner'/);
 assert.match(exportRoute,/\.eq\('mode',mode\)/);
 assert.match(agreement,/employerAccess\(organizationId\)/);
 assert.match(agreement,/\.eq\('status','accepted'\)/);
});

test('owner closes vacancy with auditable outcome and employer can inspect final status',async()=>{
 const [owner,selectUi,buyer,clientUi,sql]=await Promise.all([
  read('app/admin/crm/talent/page.tsx'),
  read('app/admin/crm/talent/case-status-selector.tsx'),
  read('app/api/talent/empresa/[organizationId]/cases/route.ts'),
  read('app/talent/empresa/[organizationId]/case-details.tsx'),
  read('supabase/manual/20261103_talent_employer_case_closure.sql')
 ]);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(owner,/closure_kind:closureKind/);
 assert.match(selectUi,/filled/);
 assert.match(selectUi,/partially_filled/);
 assert.match(selectUi,/evaluations_delivered/);
 assert.match(buyer,/closureKind:reqRow\.data\.closure_kind/);
 assert.match(clientUi,/Resultado final del servicio/);
 assert.match(sql,/TALENT_CLOSURE_CAPACITY_NOT_FILLED/);
 assert.match(sql,/TALENT_CLOSURE_PENDING_OFFERS/);
 assert.match(sql,/TALENT_CLOSURE_EVIDENCE_REQUIRED/);
});

test('legacy public Talent job-board preview and intake are retired',async()=>{
 const [page,intake,publicLanding,employer]=await Promise.all([
  read('app/talent/[[...path]]/page.tsx'),
  read('app/api/talent/commercial/leads/route.ts'),
  read('app/(public)/garciloga-talent/page.tsx'),
  read('app/talent/empresa/page.tsx')
 ]);
 assert.match(page,/redirect\('\/talent\/empresa'\)/);
 assert.match(page,/redirect\('\/garciloga-talent'\)/);
 assert.doesNotMatch(page,/LeadForm|issueFormToken|data-talent-commercial/);
 assert.match(intake,/status:410/);
 assert.doesNotMatch(intake,/commercialIntake/);
 assert.match(publicLanding,/href="\/talent\/empresa"/);
 assert.match(employer,/Sin bolsa de empleo ni directorio de candidatos/);
});
