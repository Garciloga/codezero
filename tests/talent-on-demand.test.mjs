import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cleanOdAccount,cleanOdRequest,OD_BRIEF_FIELDS} from '../lib/talent/on-demand.ts';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const positions=[{key:'customer-success',title:'Customer Success'}];
const account={companyName:'ACME México',legalName:'ACME SA',taxId:'ACM010101AAA',
 industry:'Tecnología',companySize:'11-50',website:'https://example.org',
 contactName:'Responsable RH',contactRole:'Directora',contactPhone:'+525500000000'};
const brief=Object.fromEntries(OD_BRIEF_FIELDS.map(([key])=>[key,
 ['requirements','responsibilities','competencies','interviews'].includes(key)
 ?'Criterios verificables y etapa formal':'Detalle de la vacante']));
const request={requestKey:'01234567-89ab-4cde-8f01-23456789abcd',modality:'headhunting',
 positionKey:'customer-success',openings:1,confidentiality:'strict',
 salaryMin:40000,salaryMax:70000,currency:'MXN',brief};

test('registro Talent-only validado con email exclusivamente confirmado por Auth',()=>{
 const record=cleanOdAccount(account,'verificado@example.org');
 assert.equal(record?.company_name,'ACME México');
 assert.equal(record?.contact_email,'verificado@example.org');
 assert.equal(cleanOdAccount({...account,companyName:''},'verificado@example.org'),null);
 assert.equal(cleanOdAccount({...account,website:'javascript:alert(1)'},'verificado@example.org'),null);
 assert.equal(cleanOdAccount({...account,contactEmail:'spoofed@example.org'},'verificado@example.org'),null);
});

test('briefing completo acepta solo campos controlados y posiciones oficiales',()=>{
 const normalized=cleanOdRequest(request,positions);
 assert.equal(normalized?.modality,'headhunting');
 assert.equal(normalized?.confidentiality,'strict');
 assert.equal(normalized?.position_title,'Customer Success');
 assert.equal(normalized?.brief?.competencies,brief.competencies);
 assert.equal(cleanOdRequest({...request,modality:'job_board'},positions),null);
 assert.equal(cleanOdRequest({...request,positionKey:'inventada'},positions),null);
 assert.equal(cleanOdRequest({...request,openings:3},positions),null);
 assert.equal(cleanOdRequest({...request,salaryMin:80000,salaryMax:70000},positions),null);
 assert.equal(cleanOdRequest({...request,brief:{...brief,privateCandidateId:'raw-profile'}},positions),null);
 assert.equal(cleanOdRequest({...request,brief:{...brief,interviews:''}},positions),null);
 assert.equal(cleanOdRequest({...request,modality:'talent_on_demand'},positions)?.modality,'talent_on_demand');
});

test('empresa cliente aislada del catálogo de talento y de roles Enterprise',async()=>{
 const [api,sql,portal]=await Promise.all([
  read('app/api/talent/on-demand/route.ts'),
  read('supabase/manual/20261104_talent_on_demand_v1.sql'),
  read('app/talent/on-demand/workspace.tsx')
 ]);
 assert.match(api,/user\.email_confirmed_at/);
 assert.match(api,/profile\?\.status!=='active'/);
 assert.match(api,/isTrustedBrowserRequest\(req\)/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/\.eq\('owner_user_id',ctx\.user\.id\)/);
 assert.match(api,/\.eq\('account_id',account\.data\.id\)/);
 assert.match(api,/\.eq\('requested_by',ctx\.user\.id\)/);
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all on public\.talent_od_accounts,public\.talent_od_requests,public\.talent_od_events/i);
 assert.match(sql,/TALENT_OD_MAX_TWO_ACTIVE/);
 assert.match(portal,/HeadHunting On Demand/);
 assert.match(portal,/Talent On Demand/);
 assert.doesNotMatch(api,/stripe\.checkout|stripe\.invoices|createPaymentIntent/i);
});

test('el plazo de 30 días empieza tras aceptación y al inicio operativo, no antes',async()=>{
 const [api,owner,sql]=await Promise.all([
  read('app/api/talent/on-demand/route.ts'),
  read('app/admin/crm/talent/on-demand/page.tsx'),
  read('supabase/manual/20261104_talent_on_demand_v1.sql')
 ]);
 assert.match(api,/status:'approved',accepted_at:now\.toISOString\(\)/);
 assert.match(api,/deadlineAt:null/);
 assert.match(owner,/details\.started_at=startedAt\.toISOString\(\)/);
 assert.match(owner,/details\.deadline_at=prior\.modality==='headhunting'/);
 assert.match(sql,/deadline_at=started_at\+interval '30 days'/);
 assert.match(sql,/modality='headhunting' and deadline_at is not null/);
 assert.match(sql,/modality='talent_on_demand' and deadline_at is null/);
});

test('solamente el propietario cotiza y nadie cobra antes de la contratación',async()=>{
 const [owner,publicPage,landing]=await Promise.all([
  read('app/admin/crm/talent/on-demand/page.tsx'),
  read('app/talent/on-demand/page.tsx'),
  read('app/(public)/garciloga-talent/page.tsx')
 ]);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(owner,/supportSession\(\)/);
 assert.match(owner,/status:'?quoted'?/);
 assert.match(publicPage,/TALENT_ON_DEMAND_ENABLED/);
 assert.match(landing,/HeadHunting On Demand/);
 assert.match(landing,/Talent Empresarial/);
 assert.doesNotMatch(owner,/stripe\.invoices|stripe\.checkout|paymentIntents/i);
});

test('entrevistas privadas: acceso por empresa, plataformas seguras y sin agendar citas falsas',async()=>{
 const [api,sql,client,owner]=await Promise.all([
  read('app/api/talent/on-demand/interviews/route.ts'),
  read('supabase/manual/20261104_talent_on_demand_v1.sql'),
  read('app/talent/on-demand/workspace.tsx'),
  read('app/admin/crm/talent/on-demand/page.tsx')
 ]);
 assert.match(api,/email_confirmed_at/);
 assert.match(api,/isTrustedBrowserRequest\(req\)/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/\.eq\('account_id',ctx\.account\.id\)/);
 assert.match(api,/\.eq\('requested_by',ctx\.user\.id\)/);
 assert.match(api,/\.in\('status',\['approved','in_progress','shortlist_ready'\]\)/);
 assert.match(api,/meet\.google\.com/);
 assert.match(api,/teams\.microsoft\.com/);
 assert.match(api,/zoom\.us/);
 assert.match(sql,/talent_od_interview_preferences/);
 assert.match(sql,/alter table public\.talent_od_interview_preferences enable row level security/);
 assert.match(sql,/revoke all on public\.talent_od_interview_preferences from public,anon,authenticated/);
 assert.match(client,/Guardar preferencias de entrevista/);
 assert.match(owner,/byInterview\.get\(r\.id\)/);
 assert.doesNotMatch(api,/stripe\.invoices|candidate_email|openCandidateDirectory/i);
});
