import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import published from '../lib/position-curricula/published.json' with {type:'json'};
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('empresa compra servicio desde catálogo sin permisos de reclutamiento',async()=>{
 const [landing,page,ui,access,api]=await Promise.all([
  read('app/talent/empresa/page.tsx'),
  read('app/talent/empresa/[organizationId]/page.tsx'),
  read('app/talent/empresa/[organizationId]/search.tsx'),
  read('lib/talent/employer-requests.ts'),
  read('app/api/talent/empresa/[organizationId]/requests/route.ts'),
 ]);
 assert.ok(published.length>0,'catálogo debe tener posiciones');
 assert.match(landing,/organization_memberships/);
 assert.match(access,/new Set\(\['owner','admin'\]\)/);
 assert.match(access,/profiles/);
 assert.match(page,/employerAccess\(organizationId\)/);
 assert.match(ui,/position-curricula\/published.json/);
 assert.match(ui,/Solicitar cotización/);
 assert.match(api,/talent_employer_requests/);
 assert.match(api,/published\.find\(p=>p.key===r.positionKey\)/);
 assert.match(api,/isTrustedBrowserRequest/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/fingerprint/);
 for(const source of [landing,page,ui,api])assert.doesNotMatch(source,/requireTalent\(|CandidateDirectory|talent_candidate_apply_v1|operation:'create'|can_operate/);
});

test('cliente empresarial solo ve solicitudes de su empresa, owner gestiona en CRM',async()=>{
 const [api,crm,nav]=await Promise.all([
  read('app/api/talent/empresa/[organizationId]/requests/route.ts'),
  read('app/admin/crm/talent/page.tsx'),
  read('app/admin/crm/page.tsx'),
 ]);
 assert.match(api,/\.eq\('organization_id',organizationId\)/);
 assert.match(api,/ctx\.user\.id/);
 assert.match(crm,/staff\.profile\.role!=='owner'/);
 assert.match(crm,/talent_employer_candidate_links/);
 assert.match(crm,/status==='quoted'&&quote.length<10/);
 assert.match(crm,/No se pudo guardar/);
 assert.match(nav,/href="\/admin\/crm\/talent"/);
});

test('RLS deniega Data API directa y consentimiento independiente de bolsa',async()=>{
 const [sql,ui,route,shutdown]=await Promise.all([
  read('supabase/manual/20261103_talent_employer_requests_v1.sql'),
  read('app/talent/candidate/[organizationId]/portal.tsx'),
  read('app/api/talent/candidate/[organizationId]/route.ts'),
  read('supabase/manual/20261103_talent_job_board_shutdown.sql'),
 ]);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public.talent_employer_requests from public,anon,authenticated/);
 assert.match(sql,/request_key uuid not null/);
 assert.match(sql,/unique \(organization_id, requested_by, request_key\)/);
 assert.doesNotMatch(ui,/Buscar vacantes|Postularme|tab === "Oportunidades"/);
 assert.match(ui,/Mis procesos/);
 assert.match(route,/TALENT_JOB_BOARD_REMOVED/);
 assert.match(route,/TALENT_INVITATION_REQUIRED/);
 assert.match(shutdown,/revoke all on function public.talent_candidate_apply_v1/);
});

test('solo propietario ejecuta sourcing, sin portal abierto de candidatos',async()=>{
 const [ownerPage,ownerApi,portal,network]=await Promise.all([
  read('app/admin/talent/sourcing/page.tsx'),
  read('app/api/admin/talent/sourcing/route.ts'),
  read('app/talent/candidate/[organizationId]/portal.tsx'),
  read('lib/talent/network/model.ts'),
 ]);
 assert.match(ownerPage,/staff\.profile\.role!=='owner'/);
 assert.match(ownerApi,/staff\.profile\.role!=='owner'/);
 assert.doesNotMatch(portal,/talent\/participar|void submit\(e, "enroll"\)/);
 assert.doesNotMatch(network,/self_opt_in/);
 for(const path of [
  'app/talent/participar/page.tsx','app/api/talent/directory/route.ts',
  'app/api/talent/empresa/[organizationId]/directory/route.ts',
  'app/talent/empresa/[organizationId]/candidate-directory.tsx',
  'lib/talent/directory/server.ts'
 ])await assert.rejects(read(path),{code:'ENOENT'});
});

test('solo el propietario vincula talento, candidato decide y puede retirar consentimiento',async()=>{
 const [ownerApi,privateApi,ownerUi,privateUi,sql,triggers]=await Promise.all([
  read('app/api/admin/crm/talent/candidates/route.ts'),
  read('app/api/talent/consentimiento/route.ts'),
  read('app/admin/crm/talent/page.tsx'),
  read('app/talent/consentimiento/panel.tsx'),
  read('supabase/manual/20261103_talent_employer_candidate_links.sql'),
  read('supabase/manual/20261103_talent_employer_transactional_events.sql')
 ]);
 assert.match(ownerApi,/staff\.profile\.role!=='owner'/);
 assert.match(ownerApi,/candidateInviteEligible/);
 assert.match(ownerApi,/candidateShareEligible/);
 assert.match(ownerApi,/consent_status','accepted'/);
 assert.match(privateApi,/email_hash!==contactHash\(email\)/);
 assert.match(privateApi,/isTrustedBrowserRequest/);
 assert.match(privateApi,/candidateShareEligible/);
 assert.match(privateApi,/published_at:null/);
 assert.match(ownerUi,/Presentar a esta empresa/);
 assert.match(privateUi,/Retirar consentimiento/);
 assert.match(sql,/unique \(request_id,candidate_id\)/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public.talent_employer_candidate_links from public,anon,authenticated/);
 assert.match(triggers,/security invoker/);
 assert.match(triggers,/after insert or update of consent_status,published_at/);
});

test('empresa recibe solo shortlist publicada con consentimiento verificado al leer',async()=>{
 const [api,ui]=await Promise.all([
  read('app/api/talent/empresa/[organizationId]/requests/route.ts'),
  read('app/talent/empresa/[organizationId]/search.tsx')
 ]);
 assert.match(api,/\.eq\('consent_status','accepted'\)/);
 assert.match(api,/candidateShareEligible\(p as Candidate\)/);
 assert.match(api,/\.eq\('organization_id',organizationId\)/);
 assert.match(api,/\.not\('published_at','is',null\)/);
 assert.match(ui,/shortlists\[r.id\]/);
 assert.doesNotMatch(ui,/candidate\.email|candidate\.phone|candidateId/);
});

test('cotización económica explícita sin crear pago Stripe ni calcular IVA en el CRM',async()=>{
 const [owner,client,api,sql]=await Promise.all([
  read('app/admin/crm/talent/page.tsx'),
  read('app/talent/empresa/[organizationId]/search.tsx'),
  read('app/api/talent/empresa/[organizationId]/requests/route.ts'),
  read('supabase/manual/20261103_talent_employer_quote_finance.sql')
 ]);
 assert.match(owner,/quoted_fee_cents/);
 assert.match(owner,/quoted_currency/);
 assert.match(owner,/quoted_fee_model/);
 assert.match(owner,/Honorarios propuestos \(antes de IVA\)/);
 assert.match(client,/quoted_fee_cents/);
 assert.match(client,/antes de impuestos/);
 assert.match(api,/!quote\.data\.quoted_fee_cents/);
 assert.match(sql,/check \(quoted_currency is null or quoted_currency in \('MXN','USD'\)\)/);
 assert.doesNotMatch(owner,/stripe\.checkout\.sessions\.create|createPaymentIntent|stripe\.invoices\.create/);
});
