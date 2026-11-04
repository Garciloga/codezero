import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('private Talent per-use SQL is payment-locked with denied direct access',()=>{
 const sql=read('supabase/migrations/20261104120000_talent_od_private_evaluations.sql');
 const fix=read('supabase/migrations/20261104120500_talent_od_evaluation_guard_fix.sql');
 for(const t of ['exercises','evaluation_invites','evaluation_responses','evaluation_reviews']){
  assert.match(sql,new RegExp('create table if not exists public\\.talent_od_'+t));
 }
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\\.%I from public,anon,authenticated/);
 assert.match(sql,/TALENT_OD_PAID_EVALUATION_REQUIRED/);
 assert.match(sql,/TALENT_OD_EVALUATION_LIMIT/);
 assert.match(sql,/TALENT_OD_EXERCISE_LOCKED/);
 assert.match(sql,/email_hash text not null/);
 assert.doesNotMatch(sql,/email text not null/);
 assert.match(fix,/p.status='paid'/);
 assert.match(fix,/i.accepted_by is distinct from new.candidate_user_id/);
 assert.match(fix,/i.consent_expires_at>now\\(\\)/);
 assert.doesNotMatch(fix,/perform public\\.talent_od_evaluation_paid_guard_v1\\(\\)/);
});

test('employer writes require own active account and signed paid case',()=>{
 const source=read('app/api/talent/on-demand/evaluations/route.ts');
 assert.match(source,/user\\.email_confirmed_at/);
 assert.match(source,/profile\\.data\\?\\.status!=='active'/);
 assert.match(source,/\\.eq\\('owner_user_id',ctx\\.user\\.id\\)/);
 assert.match(source,/\\.eq\\('account_id',ctx\\.account\\.id\\)/);
 assert.match(source,/payment\\.data\\?\\.status==='paid'/);
 assert.match(source,/\\.eq\\('status','paid'\\)/.test(source)? /\\.eq\\('status','paid'\\)/ : /payment\\.data\\?\\.status==='paid'/);
 assert.match(source,/consumeRateLimit/);
 assert.match(source,/contactHash\\(email\\)/);
 assert.match(source,/randomBytes\\(24\\)/);
 assert.match(source,/parseTalentRubric\\(data\\.rubric\\)/);
 assert.match(source,/scoreTalentCandidate\\(rubric,data\\.ratings\\)/);
 assert.match(source,/CONSENT_REVOKED/);
 assert.match(source,/visible=new Set/);
 assert.doesNotMatch(source,/(checkout\\.sessions\\.create|invoices\\.create|STRIPE_SECRET_KEY|serviceRoleKey)/);
});

test('candidate can only submit a work sample when email identity and scoped consent match',()=>{
 const api=read('app/api/talent/on-demand/evaluations/candidate/route.ts');
 const page=read('app/talent/on-demand/evaluacion/page.tsx');
 const ui=read('app/talent/on-demand/evaluacion/evaluation-client.tsx');
 assert.match(api,/user\\.email_confirmed_at/);
 assert.match(api,/contactHash\\(email\\)/);
 assert.match(api,/userHash!==invite\\.data\\.email_hash/);
 assert.match(api,/ctx\\.invite\\.accepted_by!==ctx\\.user\\.id/);
 assert.match(api,/ctx\\.invite\\.consent_expires_at/);
 assert.match(api,/action==='revoke'/);
 assert.match(api,/action==='submit'/);
 assert.match(api,/consumeRateLimit/);
 assert.match(page,/\\/login\\?next=/);
 assert.match(ui,/Autorizar ejercicio/);
 assert.match(ui,/Entregar respuesta/);
 assert.match(ui,/Retirar autorización/);
 assert.doesNotMatch(api,/talent_network_candidates|job_board|auto_apply/);
});

test('client portal and Harkat expose verifiable reviews without invented candidate metrics',()=>{
 const ui=read('app/talent/on-demand/portal/evaluation-panel.tsx');
 const portal=read('app/talent/on-demand/portal/portal.tsx');
 const owner=read('app/admin/talent/on-demand/workbench.tsx');
 const api=read('app/api/admin/talent/on-demand/route.ts');
 assert.match(ui,/Calificación \\(0–100\\)/);
 assert.match(ui,/Guardar evaluación y calcular promedio/);
 assert.match(ui,/evidence:String/);
 assert.match(portal,/EvaluationPanel/);
 assert.match(owner,/Seguimiento de evaluaciones privadas/);
 assert.match(owner,/Estado financiero de este expediente/);
 assert.match(api,/assessmentResponses/);
 assert.match(api,/assessmentReviews/);
 assert.match(api,/payments:payments\\.data/);
 assert.match(read('app/(public)/login/page.tsx'),/privateTalentInvitation/);
 assert.doesNotMatch(ui,/Math\\.random\\(\\)|fakeScore|mockCandidates/);
});
