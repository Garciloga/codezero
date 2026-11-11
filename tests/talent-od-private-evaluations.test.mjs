import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const has=(text,value)=>assert.ok(text.includes(value),'Missing contract: '+value);

test('paid private evaluations use RLS and deny direct client reads',()=>{
 const sql=read('supabase/migrations/20261104120000_talent_od_private_evaluations.sql');
 const fix=read('supabase/migrations/20261104120500_talent_od_evaluation_guard_fix.sql');
 for(const table of ['exercises','evaluation_invites','evaluation_responses','evaluation_reviews'])
  has(sql,'create table if not exists public.talent_od_'+table);
 for(const s of ['enable row level security','revoke all on public.%I from public,anon,authenticated',
  'TALENT_OD_PAID_EVALUATION_REQUIRED','TALENT_OD_EVALUATION_LIMIT','TALENT_OD_EXERCISE_LOCKED','email_hash text not null'])
  has(sql,s);
 assert.ok(!sql.includes('email text not null'),'Do not store cleartext invitee email');
 for(const s of ["p.status='paid'",'i.accepted_by is distinct from new.candidate_user_id',
  'i.consent_expires_at>now()'])has(fix,s);
 assert.ok(!fix.includes('perform public.talent_od_evaluation_paid_guard_v1()'));
});

test('employer can create exercises and review only paid own cases',()=>{
 const source=read('app/api/talent/on-demand/evaluations/route.ts');
 for(const s of ['user.email_confirmed_at',"profile.data?.status!=='active'",
  ".eq('owner_user_id',ctx.user.id)",".eq('account_id',ctx.account.id)",
  "payment.data?.status==='paid'",'consumeRateLimit','contactHash(email)',
  'randomBytes(24)','parseTalentRubric(data.rubric)',
  'scoreTalentCandidate(rubric,data.ratings)','CONSENT_REVOKED','visible=new Set'])
  has(source,s);
 for(const banned of ['checkout.sessions.create','invoices.create','sk_live','fakeScore'])
  assert.ok(!source.includes(banned),'Unexpected client billing or fake score: '+banned);
});

test('candidate is email-verified, consent scoped, and can revoke',()=>{
 const api=read('app/api/talent/on-demand/evaluations/candidate/route.ts');
 const page=read('app/talent/on-demand/evaluacion/page.tsx');
 const ui=read('app/talent/on-demand/evaluacion/evaluation-client.tsx');
 for(const s of ['user.email_confirmed_at','contactHash(email)','userHash!==invite.data.email_hash',
  'ctx.invite.accepted_by!==ctx.user.id','ctx.invite.consent_expires_at',
  "data.action==='revoke'","data.action==='submit'",'consumeRateLimit'])
  has(api,s);
 has(page,"'/login?next='");
 for(const s of ['Autorizar ejercicio','Entregar respuesta','Retirar autorización'])has(ui,s);
 assert.ok(!api.includes('auto_apply')&&!api.includes('job_board'));
});

test('portal and Harkat show human-scored work, not simulated candidates',()=>{
 const panel=read('app/talent/on-demand/portal/evaluation-panel.tsx');
 const portal=read('app/talent/on-demand/portal/portal.tsx');
 const owner=read('app/admin/talent/on-demand/workbench.tsx');
 const api=read('app/api/admin/talent/on-demand/route.ts');
 for(const s of ['Calificación (0–100)','Guardar evaluación y calcular promedio','evidence:String'])
  has(panel,s);
 has(portal,'EvaluationPanel');
 has(owner,'Seguimiento de evaluaciones privadas');
 has(owner,'Estado financiero de este expediente');
 for(const s of ['assessmentResponses','assessmentReviews','payments:payments.data'])has(api,s);
 has(read('app/(public)/login/login-form.tsx'),'privateTalentInvitation');
 assert.ok(!panel.includes('Math.random()')&&!panel.includes('fakeScore'));
});

test('public and candidate entry points stay hidden unless independent Talent is enabled',()=>{
 for(const p of [
  'app/talent/on-demand/page.tsx',
  'app/talent/on-demand/portal/page.tsx',
  'app/talent/on-demand/evaluacion/page.tsx',
  'app/talent/on-demand/consentimiento/page.tsx'
 ]){
  const source=read(p);
  has(source,"process.env.TALENT_ON_DEMAND_ENABLED!=='1'");
  has(source,'notFound()');
 }
 const publicPage=read('app/(public)/garciloga-talent/page.tsx');
 has(publicPage,"process.env.TALENT_ON_DEMAND_ENABLED==='1'");
});
