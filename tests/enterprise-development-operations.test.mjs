import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('suite only displays scoped existing DB records and uses the authenticated Supabase RLS client',()=>{
 const src=read('lib/enterprise-development-operations-server.ts');
 assert.match(src,/session\.supabase\.from\('suite_one_on_ones'\)/);
 assert.match(src,/session\.supabase\.from\('mentoring_pairs'\)/);
 assert.match(src,/session\.supabase\.from\('suite_mentoring_sessions'\)/);
 assert.match(src,/activeMentoringPair\(p,viewer,org\)/);
 assert.match(src,/\.eq\('owner_id',viewer\)/);
 assert.match(src,/p\.parentId===viewer/);
 assert.match(src,/trainingPlanContext\(org\)/);
 assert.doesNotMatch(src,/Math\.random|DEMO_CAUSAL/);
});
test('three real forms use server-authorized POST endpoints, not a local simulation',()=>{
 const ui=read('app/components/enterprise/enterprise-development-operations.tsx');
 const page=read('app/teams/[organizationId]/suite-360/page.tsx');
 const main=read('app/components/enterprise/enterprise-suite-360.tsx');
 for(const route of ['/api/teams/one-on-ones','/api/teams/mentoring-sessions','/api/teams/training-plans'])
  assert.ok(ui.includes('action="'+route+'"'),route);
 assert.match(ui,/name="meeting_url"/);
 assert.match(ui,/name="return_to" type="hidden" value="suite360"/);
 assert.match(ui,/Guardar borrador de plan/);
 assert.match(ui,/La asignación comienza al activar el borrador/);
 assert.doesNotMatch(ui,/fetch\(|supabase|Math\.random|localStorage/);
 assert.match(page,/enterpriseDevelopmentPanel\(org,session,command,growth\)/);
 assert.match(main,/EnterpriseDevelopmentOperations org=\{data\.organizationId\}/);
});
test('direct POST handlers retain authorization, fixed suite redirects and existing SQL mutations',()=>{
 const one=read('app/api/teams/one-on-ones/route.ts');
 const mentor=read('app/api/teams/mentoring-sessions/route.ts');
 const plan=read('app/api/teams/training-plans/route.ts');
 assert.match(one,/trustedWorkspaceMutation/);
 assert.match(mentor,/activeMentoringPair/);
 assert.match(mentor,/new URL\('\/teams\/'\+org\+/);
 assert.match(plan,/save_training_plan/);
 for(const src of [one,mentor,plan])assert.match(src,/return_to/);
 assert.match(one,/meeting_url:meetingUrl/);
 assert.match(one,/meeting_url:meetingUrl,revision/);
});
