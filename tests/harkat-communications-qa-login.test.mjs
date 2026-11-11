import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Harkat entry redirects only anonymous users to the QA sign-in flow',()=>{
 for(const path of [
  'app/admin/crm/comunicaciones/page.tsx',
  'app/admin/crm/comunicaciones/[id]/page.tsx',
  'app/admin/crm/comunicaciones/preferencias/page.tsx'
 ]){
  const s=read(path);
  assert.match(s,/getServerUser/);
  assert.match(s,/if\(!user\)redirect\('\/login\?next=\/admin\/crm\/comunicaciones'\)/);
  assert.match(s,/staff\.profile\.role!=='owner'/);
  assert.match(s,/await supportSession\(\)/);
  assert.match(s,/notFound\(\)/);
 }
});
test('Login allows only the exact Harkat destination and does not weaken redirects',()=>{
 const s=read('app/(public)/login/login-form.tsx');
 assert.match(s,/searchParams\.get\("next"\)==="\/admin\/crm\/comunicaciones"/);
 assert.match(s,/router\.push\("\/admin\/crm\/comunicaciones"\)/);
 assert.match(s,/else router\.push\("\/inicio"\)/);
});
test('Operations toggle is not bypassed and actions require owner checks',()=>{
 const center=read('app/admin/crm/comunicaciones/page.tsx');
 const helper=read('lib/operations-server.ts');
 assert.match(center,/await operationsStaff\(\)/);
 assert.match(helper,/if\(!operationsEnabled\(\)\)return null/);
 const testEndpoint=read('app/api/admin/crm/comunicaciones/prueba/route.ts');
 assert.match(testEndpoint,/staff\.profile\.role!=='owner'/);
 assert.match(testEndpoint,/harkatSelfTestQaEnvironment\(\)/);
});
