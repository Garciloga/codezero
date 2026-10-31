import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mentorSuggestions,parseMentorPreference} from '../lib/growth-suite/mentor-match.ts';
import {nextOneOnOneAction,oneOnOneDate} from '../lib/growth-suite/one-on-one-model.ts';
import {projectTransition,validProjectDraft} from '../lib/growth-suite/corporate-projects.ts';
import {scheduleUTC,validCampaignTargets} from '../lib/growth-suite/campaign-schedule.ts';
import {growthAdvancedEnabled} from '../lib/growth-suite/advanced-feature.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='123e4567-e89b-42d3-a456-426614174000',me='123e4567-e89b-42d3-a456-426614174001',other='123e4567-e89b-42d3-a456-426614174002',third='123e4567-e89b-42d3-a456-426614174003';
test('all advanced features are disabled by default and require explicit workspace-scoped rollout',()=>{
 assert.equal(growthAdvancedEnabled({}),false);
 assert.equal(growthAdvancedEnabled({CODEZERO_GROWTH_ADVANCED:'1'}),false);
 assert.equal(growthAdvancedEnabled({CODEZERO_GROWTH_ADVANCED:'0',CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
});
test('mentor matching is based solely on voluntary opt-in, same organization, topics and language',()=>{
 const input=[{user_id:other,organization_id:org,topics:['leadership','data'],language:'es',open_to_mentor:true,consent_at:'2026-10-31T12:00:00Z'},
 {user_id:third,organization_id:org,topics:['leadership'],language:'fr',open_to_mentor:true,consent_at:'2026-10-31T12:00:00Z'},
 {user_id:me,organization_id:org,topics:['leadership'],language:'es',open_to_mentor:true,consent_at:'2026-10-31T12:00:00Z'},
 {user_id:'outside',organization_id:'another',topics:['leadership'],language:'es',open_to_mentor:true,consent_at:'2026-10-31T12:00:00Z'},
 {user_id:'private',organization_id:org,topics:['leadership'],language:'es',open_to_mentor:false,consent_at:null}];
 const m=mentorSuggestions(me,org,['leadership','data'],'es',input);
 assert.deepEqual(m.map(x=>x.id),[other,third]);
 assert.equal(m[0].score,5);assert.equal(m[1].score,2);
 assert.deepEqual(mentorSuggestions(me,org,[],'es',input),[]);
});
test('mentor preference rejects unapproved topics, invalid language and too many interests',()=>{
 assert.equal(parseMentorPreference({topics:['leadership','data'],language:'es',consent:'yes'})?.open_to_mentor,true);
 assert.equal(parseMentorPreference({topics:['leadership'],language:'es',consent:null})?.open_to_mentor,false);
 assert.equal(parseMentorPreference({topics:['salary'],language:'es',consent:'yes'}),null);
 assert.equal(parseMentorPreference({topics:['data'],language:'invalid',consent:'yes'}),null);
});
test('One-on-One requires bilateral acceptance and employee approval of manager agreements',()=>{
 const base={id:org,organization_id:org,employee_id:me,manager_id:other,created_by:other,
 starts_at:'2026-11-20T12:00:00Z',status:'proposed',agenda:'Goals',agreements:'',revision:1,created_at:'',updated_at:''};
 assert.equal(nextOneOnOneAction(base,me,'accept'),true);
 assert.equal(nextOneOnOneAction(base,other,'accept'),false);
 assert.equal(nextOneOnOneAction({...base,status:'accepted'},other,'set_agreements'),true);
 assert.equal(nextOneOnOneAction({...base,status:'accepted'},me,'complete'),false);
 assert.equal(nextOneOnOneAction({...base,status:'accepted',agreements:'Agreed steps and owner'},me,'complete'),true);
 assert.equal(nextOneOnOneAction({...base,status:'completed',agreements:'Agreed steps and owner'},me,'cancel'),false);
 assert.equal(nextOneOnOneAction(base,third,'accept'),false);
 assert.ok(oneOnOneDate('2026-11-01T12:00:00Z',Date.parse('2026-10-31T00:00:00Z')));
 assert.equal(oneOnOneDate('nonsense'),null);
});
test('Enterprise ProjectProof has assignment, submission, reviewer decision and revision gates',()=>{
 const p={id:org,organization_id:org,assigned_by:other,assigned_to:me,title:'My project',
 brief:'Project requirements',due_at:'2026-12-31',state:'assigned',evidence:'',review_note:'',revision:1,created_at:'',updated_at:''};
 assert.equal(projectTransition(p,me,'submit'),true);
 assert.equal(projectTransition(p,other,'approve'),false);
 assert.equal(projectTransition({...p,state:'submitted',evidence:'Customer evidence reviewed'},other,'approve'),true);
 assert.equal(projectTransition({...p,state:'submitted',evidence:'Customer evidence reviewed'},third,'approve'),false);
 assert.equal(projectTransition({...p,state:'approved'},me,'submit'),false);
 assert.equal(validProjectDraft('Project A','Specific objective and outcome','2026-12-31',Date.parse('2026-10-31T00:00:00Z')),true);
 assert.equal(validProjectDraft('X','Brief','2026-12-31',Date.parse('2026-10-31T00:00:00Z')),false);
});
test('Campaign schedule accepts future UTC date, valid selected members, and limits recipients',()=>{
 const now=Date.parse('2026-10-31T00:00:00Z');
 assert.equal(scheduleUTC('2026-11-02T12:20',now),'2026-11-02T12:20:00.000Z');
 assert.equal(scheduleUTC('2026-10-30T12:20',now),null);
 assert.equal(scheduleUTC('2026-11-02T25:20',now),null);
 assert.deepEqual(validCampaignTargets([me,other,me],[me,other]),[me,other]);
 assert.equal(validCampaignTargets([me,third],[me,other]),null);
 assert.equal(validCampaignTargets(['fake'],['fake']),null);
});
test('staged SQL enables RLS, participant only reads and direct authenticated writes are revoked',()=>{
 const migration=read('supabase/migrations/20261103150000_growth_suite_advanced_workflows.sql');
 for(const t of ['suite_mentor_preferences','suite_one_on_ones','suite_enterprise_projects','suite_training_campaigns']){
  assert.ok(migration.includes('alter table public.'+t+' enable row level security;'));
 }
 assert.match(migration,/suite_mentor_preferences.organization_id/);
 assert.match(migration,/one on ones participants only/);
 assert.match(migration,/enterprise projects assigned member or authorized reviewer/);
 assert.match(migration,/revoke insert,update,delete on public.suite_one_on_ones/);
 assert.match(migration,/revoke insert,update,delete on public.suite_enterprise_projects/);
 assert.match(migration,/revoke insert,update,delete on public.suite_training_campaigns/);
});
test('advanced actions are disabled before migration and verify identity, CSRF origin and tenant scope',()=>{
 for(const p of ['app/api/teams/mentor-match/route.ts','app/api/teams/one-on-ones/route.ts',
 'app/api/teams/enterprise-projects/route.ts','app/api/teams/training-campaigns/route.ts']){
  const code=read(p);
  assert.ok(code.includes('growthAdvancedEnabled()'));
  assert.ok(code.includes('trustedWorkspaceMutation(req'));
  assert.ok(code.includes('workspaceUser()'));
  assert.ok(code.includes('boundedForm(req'));
  assert.ok(code.includes('consumeRateLimit('));
  assert.ok(code.includes("isUuid(org)"));
 }
 const m=read('app/api/teams/enterprise-projects/route.ts');
 assert.ok(m.includes("trainingPlanContext(org)"));
 assert.ok(m.includes("eq('organization_id',org)"));
 const o=read('app/api/teams/one-on-ones/route.ts');
 assert.ok(o.includes("candidate.data.reports_to===actor"));
 assert.ok(o.includes("eq('revision',revision)"));
});
test('scheduled job authenticates worker, uses idempotent deduplication, respects revoked courses and opt-outs',()=>{
 const route=read('app/api/cron/growth-campaigns/route.ts'),worker=read('lib/growth-suite/campaign-dispatch.ts');
 assert.ok(route.includes('workerAuthorized(req)'));
 assert.ok(route.includes('growthAdvancedEnabled()'));
 assert.ok(worker.includes("is('revoked_at',null)"));
 assert.ok(worker.includes("eq('active',true)"));
 assert.ok(worker.includes('suite-training-campaign:'));
 assert.ok(worker.includes("notify_in_app"));
 assert.ok(worker.includes("state:'dispatched'"));
 const cfg=JSON.parse(read('vercel.json'));
 assert.ok(cfg.crons.some(x=>x.path==='/api/cron/growth-campaigns'));
});

test('QA hardening revokes every inherited destructive table privilege',()=>{
 const patch=read('supabase/migrations/20261103150100_growth_suite_advanced_permission_hardening.sql');
 for(const table of ['suite_mentor_preferences','suite_one_on_ones','suite_enterprise_projects','suite_training_campaigns']){
  assert.ok(patch.includes('revoke all privileges on table public.'+table+' from public,anon,authenticated'));
 }
 assert.ok(patch.includes('grant select,insert,update,delete on table public.suite_mentor_preferences to authenticated'));
 for(const table of ['suite_one_on_ones','suite_enterprise_projects','suite_training_campaigns'])
  assert.ok(patch.includes('grant select on table public.'+table+' to authenticated'));
});
test('campaigns email queue uses existing consent and provider suppression infrastructure',()=>{
 const worker=read('lib/growth-suite/campaign-dispatch.ts');
 assert.ok(worker.includes('queueNotificationEmail'));
 assert.ok(worker.includes("queueNotificationEmail(id,'assignment'"));
 assert.ok(worker.includes('notificationEmailEnabled()'));
 assert.ok(worker.includes("p_category:'assignment'"));
 assert.ok(worker.includes("is('revoked_at',null)"));
 const route=read('app/api/cron/growth-campaigns/route.ts');
 assert.ok(route.includes('workerAuthorized'));
});
