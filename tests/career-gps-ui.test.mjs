import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Career GPS remains opt-in sandbox only with a non-indexable page',()=>{
 const server=get('lib/future-modules/career-gps-server.ts');
 const page=get('app/evolution/career-gps/page.tsx');
 assert.match(server,/workspaceSandboxEnabled\(env\)&&env\.GARCILOGA_EVOLUTION_CAREER_GPS==='1'/);
 assert.match(page,/if\(!careerGPSSandboxEnabled\(\)\)notFound\(\)/);
 assert.match(page,/robots:\{index:false,follow:false\}/);
 assert.doesNotMatch(server,/createAdminSupabase|SUPABASE_SECRET_KEY/);
});
test('self/organization protections remain in the server reader',()=>{
 const service=get('lib/future-modules/career-gps-service.ts');
 const server=get('lib/future-modules/career-gps-server.ts');
 assert.match(service,/readPerson\(session,session\.user\.id,input\.organizationId,now\)/);
 assert.match(service,/profiles\.get\(targetKey\)/);
 assert.match(server,/readTrainingPerson\(s,user,org==='personal'\?null:org,time\)/);
 assert.match(server,/readCompetencyCatalogPort\(s,org==='personal'\?null:org,\{now:time\}\)/);
});
test('Orbit X cards and module links are responsive and accessible',()=>{
 const page=get('app/evolution/career-gps/page.tsx');
 const css=get('app/evolution/career-gps/career-gps.module.css');
 const map=get('app/role-training/career-map/page.tsx');
 assert.match(page,/aria-label="Resumen de aprendizaje"/);
 assert.match(page,/view\.availablePositions\.map/);
 assert.match(page,/view\.gaps\.map/);
 assert.match(page,/Sin evidencia suficiente/);
 assert.match(page,/no se evalúa empleabilidad/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(max-width:400px\)/);
 assert.match(map,/careerGPSSandboxEnabled\(\)/);
});
