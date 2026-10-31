import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentGrowthWeek,growthCheckinInput,growthPlanAcceptedAt} from '../lib/growth-suite/weekly-checkins.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('weekly check-ins cannot be recorded for future weeks or outside 13 week duration',()=>{
 const accepted='2026-10-31T12:00:00Z';
 assert.equal(currentGrowthWeek(accepted,Date.parse(accepted)),1);
 assert.equal(currentGrowthWeek(accepted,Date.parse('2026-11-07T12:00:00Z')),2);
 assert.equal(currentGrowthWeek(accepted,Date.parse('2027-05-01T12:00:00Z')),13);
 assert.equal(currentGrowthWeek('invalid'),0);
 assert.equal(currentGrowthWeek(accepted,Date.parse('2026-10-30T12:00:00Z')),0);
});
test('reflections require bounded content and privacy defaults to off',()=>{
 const x=growthCheckinInput({reflection:'A practiced lesson',blocker:'',next:'I will practice next week',share:null});
 assert.equal(x?.shared_with_manager,false);
 assert.equal(growthCheckinInput({reflection:'A practiced lesson',blocker:'',next:'I will practice next week',share:'yes'})?.shared_with_manager,true);
 assert.equal(growthCheckinInput({reflection:'short',blocker:'',next:'I will practice next week',share:'yes'}),null);
 assert.equal(growthCheckinInput({reflection:'A practiced lesson',blocker:'',next:'short',share:'yes'}),null);
});
test('weekly RLS allows only accepted plan owner to write; manager sees exclusively shared notes',()=>{
 const s=read('supabase/migrations/20261103150200_growth_suite_weekly_checkins.sql');
 assert.ok(s.includes('enable row level security'));
 assert.ok(s.includes("p.state='accepted'"));
 assert.ok(s.includes('suite_growth_checkins.shared_with_manager'));
 assert.ok(s.includes('suite_growth_checkins.owner_id=(select auth.uid())'));
 assert.ok(s.includes('revoke all privileges'));
});
test('weekly mutations enforce current user, organization, session and accepted status',()=>{
 const r=read('app/api/growth-checkins/route.ts');
 assert.ok(r.includes('trustedWorkspaceMutation'));
 assert.ok(r.includes('consumeRateLimit'));
 assert.ok(r.includes('boundedForm'));
 assert.ok(r.includes("eq('organization_id',org).eq('user_id',s.user.id)"));
 assert.ok(r.includes("eq('state','accepted')"));
 assert.ok(r.includes('week>currentGrowthWeek'));
 assert.ok(r.includes("owner_id:s.user.id"));
 const p=read('app/plan-90/saved-plans.tsx');
 assert.ok(p.includes('shared_with_manager'));
 assert.ok(p.includes('name="share"'));
 const m=read('app/teams/[organizationId]/growth-plan/page.tsx');
 assert.ok(m.includes("eq('shared_with_manager',true)"));
});

test('accepted plan revisions cannot reset, overwrite or extend the original check-in window',()=>{
 const plan={created_at:'2026-10-30T00:00:00Z',updated_at:'2027-01-01T00:00:00Z',
  history:[{action:'proposed',at:'2026-10-30T00:00:00Z'},{action:'accept',at:'2026-11-01T00:00:00Z'},
   {action:'revision_accepted',at:'2027-01-01T00:00:00Z'}]};
 assert.equal(growthPlanAcceptedAt(plan),'2026-11-01T00:00:00Z');
 assert.equal(currentGrowthWeek(growthPlanAcceptedAt(plan),Date.parse('2027-01-01T00:00:00Z')),9);
 assert.equal(growthPlanAcceptedAt({...plan,history:[]}),plan.updated_at);
});
