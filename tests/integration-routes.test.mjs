import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('F7 rutas: worker y health autentican antes de cualquier trabajo',()=>{
 for(const route of ['app/api/integrations/worker/route.ts','app/api/integrations/health/route.ts']){
  const source=read(route);
  assert.ok(source.indexOf('workerAuthorized(')<source.indexOf('integrationsEnabled()'),route);
  assert.ok(source.indexOf('workerAuthorized(')<source.indexOf('integrationRuntime()'),route);
 }
 assert.match(read('lib/integration-server.ts'),/secret\.length>=32&&timingSafeEqual/);
});

test('F7 rutas: la administración usa membresía verificada y origen confiable',()=>{
 const source=read('app/api/company/[organizationId]/integrations/[operation]/route.ts');
 assert.match(source,/integrationMember\(org\)/);
 assert.match(source,/context:\{actor\}/,'el actor sale de la sesión, no del cuerpo');
 assert.match(source,/if\(!trustedOrigin\)return json\(\{error:'FORBIDDEN'\},403\)/);
 assert.match(source,/consumeRateLimit/);
});

test('F7 rutas: el webhook entrante no filtra detalles y el producto solo envía identificadores',()=>{
 const inbound=read('app/api/integrations/inbound/[tenantId]/[providerId]/route.ts');
 assert.match(inbound,/boundedText\(req,65536\)/);
 assert.match(inbound,/fail\('UNAVAILABLE',503\)/);
 const accept=read('app/api/teams/accept/route.ts');
 assert.match(accept,/payload: \{ user_id: context\.user\.id, invitation_id: invite \}/);
 assert.doesNotMatch(accept.slice(accept.indexOf('publishIntegrationEvent({')),/email|display_name/);
});

test('F7 rutas: apagado por defecto y planificador documentado',()=>{
 assert.match(read('lib/integration-server.ts'),/GARCILOGA_INTEGRATIONS_ENABLED==='1'/);
 assert.deepEqual(JSON.parse(read('vercel.json')).crons,[{path:'/api/integrations/worker',schedule:'17 9 * * *'}],'Hobby: un cron diario de respaldo');
 assert.match(read('supabase/templates/integration_worker_schedule.sql'),/cron\.schedule\('garciloga-integrations-worker','\* \* \* \* \*'/);
});
