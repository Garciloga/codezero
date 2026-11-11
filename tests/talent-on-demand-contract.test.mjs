import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('independent On Demand schema is isolated and defaults to no write grants',()=>{
 const sql=read('supabase/migrations/20261104082413_talent_ondemand_independent_20261104.sql');
 for(const table of ['accounts','requests','quotes','profiles','feedback','events','placements']){
  assert.match(sql,new RegExp('create table public\\.talent_od_'+table+' \\('));
  assert.match(sql,new RegExp("alter table public.talent_od_%I enable row level security"));
 }
 assert.match(sql,/revoke all on public\.talent_od_%I from public,anon,authenticated/);
 assert.match(sql,/talent_od_request_read.+owner_user_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/unique\(owner_user_id,request_key\)/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/revoke all on function public\.talent_od_accept_quote_v1/);
});
test('client actions require an authenticated verified account and fixed origin',()=>{
 const api=read('app/api/talent/on-demand/route.ts');
 assert.match(api,/user\?\.email_confirmed_at/);
 assert.match(api,/sameOrigin\(request\)/);
 assert.match(api,/existing\.data\.authorized_to_contract/);
 assert.match(api,/action==='accept_quote'/);
 assert.match(api,/talent_od_accept_quote_secure_v1/);
 assert.match(api,/TALENT_OD_TWO_ACTIVE_LIMIT/);
});
test('only the platform owner can issue quotes, present consented profiles and verify hires',()=>{
 const route=read('app/api/admin/talent/on-demand/route.ts');
 const page=read('app/admin/talent/on-demand/page.tsx');
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(page,/requireOwner\(user\.id\)/);
 assert.match(route,/consentedOdInvitations/);
 assert.match(route,/consent_reference:'verified-invitation:'/);
 assert.match(route,/invoice_status:'review'/);
 assert.doesNotMatch(route,/(checkout\.sessions\.create|invoices\.create|paymentIntents\.create)/);
});
test('Talent has three service choices and standalone onboarding preserves destination',()=>{
 const landing=read('app/talent/on-demand/page.tsx');
 const login=read('app/(public)/login/login-form.tsx');
 const publicTalent=read('app/(public)/garciloga-talent/page.tsx');
 for(const name of ['HeadHunting On Demand','Talent On Demand','Talent Empresarial'])assert.ok(landing.includes(name));
 assert.match(publicTalent,/href="\/talent\/on-demand"/);
 assert.match(login,/searchParams\.get\("next"\)==="\/talent\/on-demand\/portal"/);
});
test('long briefing includes responsibilities, competencies, salary and confidentiality',()=>{
 const portal=read('app/talent/on-demand/portal/portal.tsx');
 const validator=read('lib/talent/on-demand.ts');
 for(const field of ['responsibilities','requirements','competencies','confidentialInstructions','interviewProcess','success30','success60','success90']) {
  assert.ok(portal.includes(field),field);assert.ok(validator.includes(field),field);
 }
 assert.ok(portal.includes('salaryMin'));assert.ok(portal.includes('confidentiality'));
});

test('pay-per-use cannot unlock access merely by quote acceptance',()=>{const sql=read('supabase/migrations/20261104082827_talent_ondemand_payment_gate_20261104.sql');assert.match(sql,/r\.service='headhunting_success'/);assert.match(sql,/status='payment_pending'/);assert.match(sql,/target_at=null/);});

test('Talent-only registration never enrolls a recruiter into the learning position',()=>{
 const login=read('app/(public)/login/login-form.tsx');
 const api=read('app/api/talent/on-demand/route.ts');
 const portal=read('app/talent/on-demand/portal/portal.tsx');
 assert.match(login,/talentOnly = searchParams\.get\("next"\)==="\/talent\/on-demand\/portal"/);
 assert.match(login,/talentOnly\|\|privateTalentInvitation/);
 assert.match(login,/!talentOnly&&!privateTalentInvitation&&<div><label htmlFor="learning_position_key"/);
 assert.match(api,/CONTACT_EMAIL_MUST_MATCH_VERIFIED_ACCOUNT/);
 assert.match(api,/user\.email\?\.toLowerCase\(\)/);
 assert.match(portal,/Correo de cuenta verificado/);
});

test('entrevistas virtuales requieren consentimiento, propietario y aislamiento empresarial',()=>{
 const migration=read('supabase/migrations/20261104085424_talent_ondemand_interviews_20261104.sql');
 const helper=read('lib/talent/on-demand-interviews.ts');
 const owner=read('app/api/admin/talent/on-demand/route.ts');
 const client=read('app/api/talent/on-demand/route.ts');
 const ownerUI=read('app/admin/talent/on-demand/workbench.tsx');
 const clientUI=read('app/talent/on-demand/portal/portal.tsx');
 assert.match(migration,/foreign key\(request_id,owner_user_id\)/);
 assert.match(migration,/foreign key\(request_id,profile_id\)/);
 assert.match(migration,/enable row level security/);
 assert.match(migration,/revoke all on public\.talent_od_interviews from public,anon,authenticated/);
 assert.match(migration,/owner_user_id=\(select auth\.uid\(\)\)/);
 assert.match(helper,/meet\.google\.com/);
 assert.match(helper,/teams\.microsoft\.com/);
 assert.match(helper,/zoom\.us/);
 assert.match(helper,/url\.protocol!=='https:'/);
 assert.match(owner,/requireOwner\(user\.id\)/);
 assert.match(owner,/action==='schedule_interview'/);
 assert.match(owner,/consent_verified_at/);
 assert.match(client,/\.eq\('owner_user_id',user\.id\)\.eq\('status','scheduled'\)/);
 assert.match(ownerUI,/scheduleInterview/);
 assert.match(clientUI,/Unirme a la reunión/);
 assert.match(clientUI,/rel="noopener noreferrer"/);
});

test('current OD consent gates hide revoked data, and legal quote hash is mandatory',()=>{
 const route=read('app/api/talent/on-demand/route.ts');
 const owner=read('app/api/admin/talent/on-demand/route.ts');
 const sql=read('supabase/migrations/20261104093000_talent_ondemand_verified_consent.sql');
 const quote=read('supabase/migrations/20261104100000_talent_ondemand_quote_integrity.sql');
 const revoke=read('supabase/migrations/20261104110000_talent_ondemand_revocation_cascade.sql');
 assert.match(route,/visibleOdProfiles/);
 assert.match(route,/quoteHash/);
 assert.match(owner,/consentedOdInvitations/);
 assert.match(owner,/visibleOdProfiles/);
 assert.match(owner,/hireEvidence/);
 assert.match(owner,/salary_monthly_cents/);
 assert.match(sql,/revoke select on public\.talent_od_profiles from authenticated/);
 assert.match(sql,/revoke select on public\.talent_od_interviews from authenticated/);
 assert.match(quote,/p_expected_hash/);
 assert.match(quote,/status='payment_pending'/);
 assert.match(revoke,/withdrawn_at/);
 assert.match(revoke,/status='cancelled'/);
});
test('one vacancy per independent request and no early success invoice',()=>{
 const schema=read('supabase/migrations/20261104111500_talent_ondemand_one_vacancy_per_case.sql');
 const ledger=read('supabase/migrations/20261104103000_talent_ondemand_success_fee_snapshot.sql');
 const owner=read('app/api/admin/talent/on-demand/route.ts');
 assert.match(schema,/check\(openings=1\)/);
 assert.match(ledger,/TALENT_OD_SUCCESS_FEE_AMOUNT_MISMATCH/);
 assert.match(owner,/invoice_status:'review'/);
 assert.doesNotMatch(owner,/(stripe\.checkout|stripe\.invoices\.create|paymentIntents\.create)/i);
});
