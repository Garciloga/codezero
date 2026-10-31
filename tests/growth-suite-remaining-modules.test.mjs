import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {impactCsvCell,buildImpactCsv,impactEvidenceChecks} from '../lib/growth-suite/impact-report.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const uuid='123e4567-e89b-42d3-a456-426614174000';

test('Academy learning acknowledgements are self-owned, tenant-scoped and never certifications',()=>{
 const sql=read('supabase/migrations/20261103150600_growth_suite_academy_read_progress.sql');
 assert.ok(sql.includes('enable row level security'));
 assert.ok(sql.includes('user_id=(select auth.uid())'));
 assert.ok(sql.includes('a.published'));
 assert.ok(sql.includes('i.organization_id=suite_academy_read_progress.organization_id'));
 assert.ok(sql.includes('grant select,insert,delete'));
 const route=read('app/api/teams/academy/progress/route.ts');
 for(const x of ['growthAdvancedEnabled()','trustedWorkspaceMutation','workspaceUser()', 'consumeRateLimit','boundedForm','itemsForMember','session.supabase.from','published'])assert.ok(route.includes(x),x);
 assert.ok(!route.includes('createAdminSupabase'));
 const ui=read('app/teams/[organizationId]/academy/page.tsx');
 assert.ok(ui.includes('viewed.has(i.id)'));assert.ok(ui.includes("name=\"action\""));
 assert.ok(ui.includes('academy.data?.published===true'));
});
test('Career Mobility aspirations are private to their owner and cannot change the job itself',()=>{
 const sql=read('supabase/migrations/20261103150700_growth_suite_private_career_target.sql');
 assert.ok(sql.includes('enable row level security'));
 assert.ok(sql.includes('primary key(organization_id,user_id)'));
 assert.ok(sql.includes('user_id=(select auth.uid())'));
 const api=read('app/api/growth/mobility-target/route.ts');
 for(const x of ['growthAdvancedEnabled()','roleTrainingEnabled()','trustedWorkspaceMutation','workspaceUser()','consumeRateLimit','ROLE_WORKFLOWS',"eq('active',true)",'suite_career_targets'])assert.ok(api.includes(x),x);
 assert.ok(api.includes("member_kind==='partner'"));
 assert.ok(api.includes("x.member_kind!=='partner'"));
 assert.ok(!api.includes("update({job_title"));
 const page=read('app/growth/mobility/page.tsx');
 for(const locale of ['es:{','en:{','pt:{','fr:{'])assert.ok(page.includes(locale));
 assert.ok(page.includes('name="motivation"'));
});
test('Onboarding self-service always requests actor and target as the signed-in user',()=>{
 const page=read('app/teams/[organizationId]/my-onboarding/page.tsx');
 assert.ok(page.includes('p_actor:s.user.id,p_user:s.user.id'));
 assert.ok(page.includes("eq('organization_id',org).eq('user_id',s.user.id)"));
 assert.ok(page.includes('evaluateOnboarding(own'));
 assert.ok(page.includes('next=evaluation.items.find'));
 assert.ok(page.includes("member_kind==='partner'"));
 const suite=read('lib/growth-suite/catalog.ts');
 assert.ok(suite.includes("'/my-onboarding'"));
});
test('Learning ROI checks actual baseline, source, samples and comparison without guessing',()=>{
 const measures=[
 {cohort:'trained',period:'baseline',mean:15,sample_size:12,source:'CRM report',recorded_at:'2026-09-01'},
 {cohort:'trained',period:'after',mean:12,sample_size:13,source:'CRM report',recorded_at:'2026-10-01'}
 ];
 const c=impactEvidenceChecks(measures);
 assert.deepEqual(c.map(x=>x.ok),[true,true,true,false,false]);
 assert.deepEqual(impactEvidenceChecks([]).map(x=>x.ok),[false,false,false,false,false]);
 const study={id:uuid,name:'Impact on support',metric:'Time to resolve',unit:'hours',better:'lower',
  training_cost:100,value_per_unit:20,currency:'MXN',baseline_label:'September',after_label:'October',method_notes:null};
 const csv=buildImpactCsv(study,measures);
 assert.ok(csv.includes('CRM report'));
 assert.ok(csv.includes('Advertencia metodológica'));
 assert.ok(csv.includes('El reporte no prueba causalidad'));
 assert.ok(csv.includes('Impact on support'));
});
test('CSV sanitizes spreadsheet formulas and quotes, preserving actual negative numbers',()=>{
 assert.equal(impactCsvCell('=HYPERLINK("evil","x")'),String.raw`"'=HYPERLINK(""evil"",""x"")"`);
 assert.equal(impactCsvCell('  +cmd'),'"\'  +cmd"');
 assert.equal(impactCsvCell('@SUM'),'"\'@SUM"');
 assert.equal(impactCsvCell(-27),'"-27"');
 assert.equal(impactCsvCell('a,b'),'"a,b"');
});
test('ROI export always rechecks active owner/admin, study organization, and no-store headers',()=>{
 const route=read('app/api/teams/impact/report/route.ts');
 for(const x of ['workspaceUser()', "['owner','admin']", ".eq('organization_id',org).eq('id',id)",'Cache-Control', 'no-store','text/csv', 'buildImpactCsv'])assert.ok(route.includes(x),x);
 assert.ok(route.includes("member_kind!=='employee'"));
 const page=read('app/teams/[organizationId]/impact/page.tsx');
 assert.ok(page.includes('impactEvidenceChecks'));
 assert.ok(page.includes('/api/teams/impact/report?'));
});

test('read-only self onboarding preserves manager-only confirmation flow',()=>{
 const page=read('app/teams/[organizationId]/my-onboarding/page.tsx');
 assert.ok(!page.includes('action="/api/onboarding/milestone"'));
 assert.ok(page.includes('p_user:s.user.id'));
 assert.ok(page.includes('evaluation.phases.map'));
 const management=read('app/teams/[organizationId]/onboarding/page.tsx');
 assert.ok(management.includes('p.can_manage'));
 assert.ok(management.includes('Mi incorporación 30/60/90'));
});

test('academy direct API inserts cannot mark material hidden by partner audience or position',()=>{
 const sql=read('supabase/migrations/20261103150800_growth_suite_academy_audience_guard.sql');
 assert.ok(sql.includes('on public.suite_academy_read_progress for insert to authenticated'));
 assert.ok(sql.includes("i.audience='partners' and m.member_kind='partner'"));
 assert.ok(sql.includes("i.audience='employees' and m.member_kind is distinct from 'partner'"));
 assert.ok(sql.includes('m.learning_position_key=any(i.positions)'));
 assert.ok(sql.includes('a.published'));
 assert.ok(sql.includes('user_id=(select auth.uid())'));
});
