import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activeMentoringPair,mentoringSessionActionAllowed,mentoringSessionDate} from '../lib/growth-suite/mentoring-sessions.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='123e4567-e89b-42d3-a456-426614174000';
const mentor='123e4567-e89b-42d3-a456-426614174001';
const mentee='123e4567-e89b-42d3-a456-426614174002';
const outsider='123e4567-e89b-42d3-a456-426614174003';
const pair={id:org,organization_id:org,mentor_id:mentor,mentee_id:mentee,mentor_accepted_at:'2026-10-30T12:00:00Z',mentee_accepted_at:'2026-10-30T12:00:00Z',ended_at:null};
const session={id:'123e4567-e89b-42d3-a456-426614174005',organization_id:org,pair_id:org,created_by:mentor,scheduled_at:'2026-11-10T18:00:00Z',agenda:'Review a real-world scenario',state:'proposed',summary:'',revision:1};
test('mutual acceptance and matching organization are required for mentoring',()=>{
 assert.equal(activeMentoringPair(pair,mentor,org),true);
 assert.equal(activeMentoringPair(pair,mentee,org),true);
 assert.equal(activeMentoringPair(pair,outsider,org),false);
 assert.equal(activeMentoringPair({...pair,mentor_accepted_at:null},mentee,org),false);
 assert.equal(activeMentoringPair({...pair,ended_at:'2026-10-31T00:00:00Z'},mentor,org),false);
 assert.equal(activeMentoringPair(pair,mentor,'another-org'),false);
});
test('invitee accepts; mentor documents; mentee confirms completion',()=>{
 assert.equal(mentoringSessionActionAllowed(pair,session,mentee,'accept'),true);
 assert.equal(mentoringSessionActionAllowed(pair,session,mentor,'accept'),false);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,state:'accepted'},mentor,'summarize'),true);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,state:'accepted'},mentee,'summarize'),false);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,state:'accepted'},mentee,'complete'),false);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,state:'accepted',summary:'Practice completed and reviewed'},mentee,'complete'),true);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,state:'completed'},mentor,'cancel'),false);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,pair_id:outsider},mentee,'accept'),false);
 assert.equal(mentoringSessionActionAllowed(pair,{...session,revision:0},mentee,'accept'),false);
 assert.equal(mentoringSessionActionAllowed(pair,session,outsider,'cancel'),false);
});
test('scheduled dates must be real, in future and within 90 days in UTC',()=>{
 const now=Date.parse('2026-10-31T00:00:00Z');
 assert.equal(mentoringSessionDate('2026-11-01T18:00',now),'2026-11-01T18:00:00.000Z');
 assert.equal(mentoringSessionDate('2026-10-30T18:00',now),null);
 assert.equal(mentoringSessionDate('2026-02-30T10:00',now),null);
 assert.equal(mentoringSessionDate('2026-11-01T29:00',now),null);
 assert.equal(mentoringSessionDate('2027-10-31T10:00',now),null);
});
test('session writes verify both active members, actor and revision; RLS restricts direct reads',()=>{
 const route=read('app/api/teams/mentoring-sessions/route.ts');
 for(const check of ['growthAdvancedEnabled()','trustedWorkspaceMutation','workspaceUser()','consumeRateLimit','boundedForm','activeMentoringPair','mentoringSessionActionAllowed',".eq('organization_id',org)",".eq('revision',revision)"])
  assert.ok(route.includes(check),check);
 const migration=read('supabase/migrations/20261103150400_growth_suite_mentoring_sessions.sql');
 assert.ok(migration.includes('enable row level security'));
 assert.ok(migration.includes('p.mentor_accepted_at is not null and p.mentee_accepted_at is not null'));
 assert.ok(migration.includes('p.ended_at is null'));
 assert.ok(migration.includes('grant select on table public.suite_mentoring_sessions to authenticated'));
 assert.ok(migration.includes('revoke all privileges on table public.suite_mentoring_sessions'));
});
test('daily session reminders are deduplicated, authenticated and skip revoked memberships and mentoring',()=>{
 const r=read('lib/growth-suite/session-reminders.ts');
 assert.ok(r.includes("p_dedupe:'suite:one-on-one:'"));
 assert.ok(r.includes("p_dedupe:'suite:mentoring-session:'"));
 assert.ok(r.includes('employee.reports_to!==m.manager_id'));
 assert.ok(r.includes('p.ended_at'));
 assert.ok(r.includes("eq('active',true)"));
 assert.ok(r.includes("notify_in_app"));
 assert.ok(!r.includes('queueNotificationEmail('));
 const cron=read('app/api/cron/growth-campaigns/route.ts');
 assert.ok(cron.includes('workerAuthorized(req)'));
 assert.ok(cron.includes('dispatchDevelopmentSessionReminders()'));
});

test('participant-only mentoring agreement RLS fixes nested session read without outsider access',()=>{
 const patch=read('supabase/migrations/20261103150500_growth_suite_mentoring_read_access.sql');
 assert.ok(patch.includes('grant select on public.mentoring_pairs to authenticated'));
 assert.ok(patch.includes('Mentoring agreement readable only by active participants'));
 assert.ok(patch.includes('mentor_id=(select auth.uid()) or mentee_id=(select auth.uid())'));
 assert.ok(patch.includes('Mentoring sessions readable only by consenting participants'));
 assert.ok(patch.includes('p.ended_at is null'));
});
test('unsent training campaigns may be rescheduled by their creator only, with version lock',()=>{
 const route=read('app/api/teams/training-campaigns/route.ts');
 assert.ok(route.includes("if(action==='reschedule')"));
 assert.ok(route.includes("eq('created_by',s.user.id)"));
 assert.ok(route.includes("eq('state','scheduled')"));
 assert.ok(route.includes("eq('updated_at',version)"));
 assert.ok(route.includes("gt('starts_at',now)"));
 assert.ok(route.includes('scheduleUTC('));
 const page=read('app/teams/[organizationId]/training-campaigns/page.tsx');
 assert.ok(page.includes('name="updated_at"'));
 assert.ok(page.includes('value="reschedule"'));
 for(const language of ['es:','en:','pt:','fr:'])assert.ok(page.includes(language));
});

test('mentoring matching and session screens include all four supported languages',()=>{
 const match=read('app/teams/[organizationId]/mentor-match/page.tsx');
 const sessions=read('app/teams/[organizationId]/mentoring-sessions/page.tsx');
 for(const value of ['es:{','en:{','pt:{','fr:{']){assert.ok(match.includes(value),value);assert.ok(sessions.includes(value),value);}
 assert.ok(match.includes('localeContext()'));
 assert.ok(sessions.includes('localeContext()'));
 const catalog=read('lib/growth-suite/catalog.ts');
 assert.ok(catalog.includes('La sugerencia privada no asigna metas'));
 assert.ok(catalog.includes('el correo solo se envía con consentimiento'));
});

test('separate campaign email approval flag must gate queueing as well as sending',()=>{
 const enqueue=read('lib/growth-suite/campaign-dispatch.ts');
 const cron=read('app/api/cron/growth-campaigns/route.ts');
 assert.ok(enqueue.includes("CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'&&notificationEmailEnabled()"));
 assert.ok(cron.includes("CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'&&notificationEmailEnabled()"));
 assert.ok(enqueue.includes('queueNotificationEmail'));
});
