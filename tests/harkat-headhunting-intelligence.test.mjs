import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {headhuntingSignal} from '../lib/harkat/headhunting-signal.ts';
import {compareCompetencies} from '../lib/harkat/talent-competency-comparison.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const clock=Date.parse('2026-11-04T02:44:00Z');
const item={id:'req-1',status:'in_progress',created_at:'2026-11-01T00:00:00Z'};
const signal=(c=item,a=[],i=[],tasks=[],shown=1)=>headhuntingSignal(c,a,i,tasks,shown,clock);

test('operational signal prioritizes real client action and never treats TEST invoices as LIVE',()=>{
 assert.equal(signal(item,[],[{request_id:'req-1',mode:'test',state:'disputed'}]).tone,'green');
 assert.equal(signal(item,[],[{request_id:'req-1',mode:'live',state:'disputed'}]).tone,'red');
 assert.equal(signal(item,[],[],[{request_id:'req-1',status:'planned',due_at:'2026-11-01T00:00:00Z'}]).tone,'red');
 assert.equal(signal(item,[],[],[{request_id:'other',status:'planned',due_at:'2026-11-01T00:00:00Z'}]).tone,'green');
 assert.equal(signal(item,[],[],[{request_id:'req-1',status:'completed',due_at:'2026-11-01T00:00:00Z'}]).tone,'green');
 assert.equal(signal({...item,status:'requested'},[],[],[],0).tone,'red');
 assert.equal(signal({...item,status:'requested',created_at:'2026-11-04T02:00:00Z'},[],[],[],0).tone,'amber');
 assert.equal(signal({...item,status:'approved'},[],[],[],0).tone,'amber');
 assert.equal(signal({...item,status:'approved'},[{request_id:'req-1',status:'accepted'}],[],[],0).tone,'green');
 assert.equal(signal(item,[],[],[],0).tone,'amber');
 assert.equal(signal(item,[],[{request_id:'req-1',mode:'live',state:'open'}],[],1).tone,'amber');
});

test('Harkat dashboard is owner only, sourced from private business records',()=>{
 const p=read('app/admin/crm/headhunting/page.tsx');
 assert.match(p,/staff\.profile\.role!=='owner'/);
 assert.match(p,/await supportSession\(\)/);
 assert.match(p,/robots:\{index:false,follow:false\}/);
 for(const name of ['organizations','crm_accounts','talent_employer_requests','talent_employer_candidate_links',
  'talent_employer_case_evidence','talent_employer_service_invoices','talent_employer_case_activities',
  'talent_employer_service_agreements'])
  assert.ok(p.includes("db.from('"+name+"')"),'Missing '+name);
 assert.match(p,/headhuntingSignal\(/);
 assert.match(p,/case='\+encodeURIComponent\(c\.id\)/);
 assert.match(p,/Margen provisional de la empresa/);
 assert.match(p,/db.from\('talent_employer_case_costs'\)/);
 assert.match(p,/const canMargin=completePortfolio/);
 assert.match(p,/href=\{'\/admin\/crm\/headhunting\/costos\?case='/);
 assert.match(p,/mode==='live'/);
 assert.doesNotMatch(p,/\.insert\(|\.update\(|\.upsert\(|\.rpc\(/);
});

test('human assessment checks consent and reviewed evidence; no autonomous hiring',()=>{
 const route=read('app/api/admin/crm/evaluaciones/route.ts');
 const view=read('app/admin/crm/evaluaciones/page.tsx');
 const sql=read('supabase/manual/20261103_talent_employer_assessment_recommendations.sql');
 for(const v of ['isTrustedBrowserRequest','consumeRateLimit',"staff.profile.role!=='owner'",
  'await supportSession()','candidateShareEligible','link.data.consent_status','TALENT_REVIEWED_EVIDENCE_REQUIRED'])
  assert.ok(route.includes(v),v);
 assert.match(route,/\.eq\('request_id',requestId\)/);
 assert.match(route,/talent_employer_assessment_recommendations'\)\.insert/);
 assert.match(route,/NextResponse\.redirect\(target,303\)/);
 assert.match(view,/candidateShareEligible\(person\?\?null\)/);
 assert.match(view,/official-templates\.json/);
 assert.match(view,/officialRubrics\.find\(r=>r\.program===selected\.position_key\)/);
 assert.match(view,/catalogCompetencies/);
 assert.match(view,/Coincidencia|coincidencia/);
 assert.match(view,/no (?:asignamos|genera).*automátic/i);
 assert.match(view,/Guardar nueva versión privada/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.talent_employer_assessment_recommendations from public,anon,authenticated/);
 assert.match(sql,/grant select,insert on public\.talent_employer_assessment_recommendations to service_role/);
 assert.doesNotMatch(sql,/grant (?:select|insert|update) on public\.talent_employer_assessment_recommendations to authenticated/);
 assert.doesNotMatch(route,/talent_candidate_apply_v1|talent_applications|publish_offer|hire_confirmed/);
});

test('new modules respect appearance settings and provide mobile layouts',()=>{
 const c=read('app/admin/crm/headhunting/headhunting.css');
 const e=read('app/admin/crm/evaluaciones/evaluaciones.css');
 const crm=read('app/admin/crm/page.tsx');
 for(const token of ['--vivo-text','--vivo-muted','--vivo-surface','--vivo-primary','--vivo-border'])
  assert.ok(c.includes('var('+token),token);
 assert.match(c,/@media\(max-width:600px\)/);
 assert.match(e,/@media\(max-width:680px\)/);
 assert.match(crm,/href="\/admin\/crm\/headhunting"/);
 assert.match(crm,/href="\/admin\/crm\/evaluaciones"/);
 assert.doesNotMatch(c,/prefers-color-scheme:\s*dark/);
});

test('cost ledger is owner-only, immutable after entry and never treats proposed fees as revenue',()=>{
 const sql=read('supabase/manual/20261103_talent_employer_case_costs.sql');
 const api=read('app/api/admin/crm/headhunting/costs/route.ts');
 const page=read('app/admin/crm/headhunting/costos/page.tsx');
 for(const v of ['enable row level security','revoke all on public.talent_employer_case_costs from public,anon,authenticated',
   'talent_employer_case_costs_immutable','grant select,insert,update on public.talent_employer_case_costs to service_role'])
  assert.ok(sql.includes(v),v);
 for(const v of ["staff.profile.role!=='owner'",'await supportSession()','isTrustedBrowserRequest',
   'consumeRateLimit', "action==='void'",'TALENT_COST_CURRENCY_MISMATCH'])
  assert.ok(api.includes(v),v);
 assert.match(page,/mode==='live'&&x.state==='paid'/);
 assert.match(page,/Number\(x.refunded_cents\?\?0\)>0/);
 assert.match(page,/const canEstimate=fullData&&!refunds&&sameCurrency&&amountsVerified&&posted.length>0&&paid.length>0/);
 assert.match(page,/No calculable/);
 assert.match(page,/no incluye comisiones sin documentar/);
 assert.doesNotMatch(api,/STRIPE_SECRET_KEY|createInvoice|stripe\.invoices\.create/);
});


test('company executive report is tenant-scoped, private to owner and never publishes candidate identity',()=>{
 const page=read('app/admin/crm/headhunting/empresa/[organizationId]/page.tsx');
 const css=read('app/admin/crm/headhunting/empresa/[organizationId]/empresa.css');
 const home=read('app/admin/crm/headhunting/page.tsx');
 for(const guard of ["staff.profile.role!=='owner'",'await supportSession()', 'isUuid(organizationId)',"eq('organization_id',organizationId)"])
  assert.ok(page.includes(guard),guard);
 assert.match(page,/\.in\('request_id',scoped\)/);
 assert.match(page,/mode==='live'/);
 assert.match(page,/const marginReady=complete&&paid.length>0&&actual.length>0&&currencies.length===1&&!refunds&&validAmounts/);
 assert.match(page,/No calculable/);
 assert.match(page,/published\(c\.id\)/);
 assert.match(page,/No contiene identidades ni dictámenes de candidatos/);
 assert.doesNotMatch(page,/display_name|full_name|candidate_email|resume_url|personal_email/);
 assert.doesNotMatch(page,/\.insert\(|\.update\(|\.upsert\(/);
 assert.match(home,/admin\/crm\/headhunting\/empresa\//);
 assert.match(css,/@media print/);
 assert.match(css,/@media\(max-width:500px\)/);
 assert.match(page,/robots:\{index:false,follow:false\}/);
});

test('database enforces assessment recommendation pairing within the same employer case',()=>{
 const guard=read('supabase/manual/20261103_talent_assessment_request_link_integrity.sql');
 assert.ok(guard.includes('create unique index if not exists talent_employer_candidate_links_request_id_id_idx'));
 assert.ok(guard.includes('foreign key (request_id,link_id)'));
 assert.ok(guard.includes('references public.talent_employer_candidate_links(request_id,id)'));
 assert.ok(guard.includes('talent_assessment_recommendations_link_request_fkey'));
 assert.doesNotMatch(guard,/grant (?:insert|select|update) on public\.talent_employer_assessment_recommendations to authenticated/);
});


test('comparisons include all employer requirements and the published rubric without ranking people',()=>{
 const sample=compareCompetencies(
  ['Resolución de conflictos','Comunicación'],
  ['Resolucion de conflictos','Pensamiento crítico'],
  ['COMUNICACIÓN','pensamiento critico']
 );
 assert.equal(sample.length,3);
 assert.deepEqual(sample.map(s=>s.source),['both','catalog','company']);
 assert.deepEqual(sample.map(s=>s.declared),[false,true,true]);
 assert.equal(compareCompetencies([],[],['irrelevant']).length,0);
 const view=read('app/admin/crm/evaluaciones/page.tsx');
 assert.match(view,/compareCompetencies\(catalogCompetencies,companyCompetencies,skills\)/);
 assert.match(view,/\.in\('id',candidateIds.length\?candidateIds:/);
 assert.doesNotMatch(view,/talent_network_candidates'\)\.select\([^)]*\)\.limit\(2000\)/);
 const dbGuard=read('supabase/manual/20261103_talent_assessment_current_consent_gate.sql');
 assert.match(dbGuard,/for share/i);
 assert.match(dbGuard,/consent_status is distinct from 'accepted'/);
 assert.match(dbGuard,/item->>'purpose'='talent_pool'/);
 assert.match(dbGuard,/item->>'withdrawn_at' is null/);
 assert.match(dbGuard,/\(item->>'expires_at'\)::timestamptz>now\(\)/);
 assert.match(dbGuard,/before insert on public.talent_employer_assessment_recommendations/);
 const api=read('app/api/admin/crm/evaluaciones/route.ts');
 assert.match(api,/added.error.code==='23514'/);
 assert.match(api,/TALENT_CONSENT_WITHDRAWN',409/);
});


test('private evaluation exposes complete human rubric and auditable decision history to the owner',()=>{
 const page=read('app/admin/crm/evaluaciones/page.tsx');
 const css=read('app/admin/crm/evaluaciones/evaluaciones.css');
 assert.match(page,/Consultar rúbrica oficial completa/);
 assert.match(page,/official.criteria.map/);
 assert.match(page,/Consultar historial interno completo/);
 assert.match(page,/history.map/);
 assert.match(page,/h.evidence_summary/);
 assert.match(page,/h.strengths.join/);
 assert.match(page,/h.gaps.join/);
 assert.match(page,/recommendationsReady&&!limited/);
 assert.match(css,/summary:focus-visible/);
 assert.doesNotMatch(page,/contratabilidad\s*:/i);
});
