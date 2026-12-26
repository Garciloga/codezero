import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('individual trajectory requires membership and selects only the signed-in actor',()=>{
 const page=text('app/teams/[organizationId]/mi-trayectoria/page.tsx');
 assert.match(page,/requireOrganization\(organizationId,\['owner','admin','manager','supervisor','learner'\]\)/);
 assert.match(page,/d\.people\.find\(p=>p\.user_id===d\.user\.id&&p\.active\)/);
 assert.match(page,/\.eq\('user_id',d\.user\.id\)/);
 assert.match(page,/if\(!me\)notFound\(\)/);
 assert.doesNotMatch(page,/createAdminSupabase|service_role|\.insert\(|\.update\(|\.delete\(/);
});
test('trajectory distinguishes actual academic practice evidence from labor decisions',()=>{
 const page=text('app/teams/[organizationId]/mi-trayectoria/page.tsx');
 assert.match(page,/scored=me\.competencies\.filter/);
 assert.match(page,/score!==null/);
 assert.match(page,/total>0&&completed<=total/);
 assert.match(page,/No representa desempeño laboral/);
 assert.match(page,/no se infiere progreso/i);
 assert.match(page,/no se supone un resultado/);
});
test('Suite 360 graph deep-link is visible to managers but employee experience is safe',()=>{
 const hub=text('lib/orbit-team-hub.ts');
 assert.match(hub,/Mi trayectoria 360/);
 assert.match(hub,/base\+'\/mi-trayectoria'/);
 assert.match(hub,/if\(\['owner','admin','manager','supervisor'\]\.includes\(role\)\)/);
 assert.match(hub,/suite-360\?vista=red/);
 const suite=text('app/teams/[organizationId]/suite-360/page.tsx');
 assert.match(suite,/requireOrganization\(org,LEADERS\)/);
 assert.match(suite,/authorizedViews\.includes\(vista as EnterpriseSuiteSection\)/);
 assert.match(suite,/initialSection=\{initialSection\}/);
});
test('portal does not use demo fixtures and links to authentic operations',()=>{
 const page=text('app/teams/[organizationId]/mi-trayectoria/page.tsx');
 assert.doesNotMatch(page,/demo-showcase|DEMO_PEOPLE|Math\.random|fixtures/);
 assert.match(page,/href="\/detroid\/experiencia"/);
 assert.match(page,/href="\/decisions"/);
 assert.match(page,/href=\{base\+'\/tasks'\}/);
 const graph=text('app/components/enterprise/enterprise-live-network.tsx');
 assert.match(graph,/person\.href/);
 assert.match(graph,/buildEnterpriseLiveGraph/);
 assert.doesNotMatch(graph,/DEMO_PEOPLE|demoCausal|mock/);
});
