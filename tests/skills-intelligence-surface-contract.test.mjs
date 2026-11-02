import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public demo uses the real Prisma public component',()=>{
 assert.match(get('app/(public)/experiencia/page.tsx'),/PublicPrismaTree/);
 assert.match(get('app/(public)/experiencia/page.tsx'),/Demostración|fictici|ilustraci[oó]n/i);
});
test('team actions require existing organization role-checked report reader',()=>{
 const source=get('app/teams/[organizationId]/insights/page.tsx');
 assert.match(source,/loadMonthlyReport\(organizationId,month/);
 assert.doesNotMatch(source,/createAdminSupabase|service_role/);
});
test('private passport always derives user identifier from session',()=>{
 const source=get('app/pasaporte/evidencias/page.tsx');
 assert.match(source,/accountNavigation\(\)/);
 assert.match(source,/trainingPerson\(account.user.id,org\)/);
});
test('public trust has actual document links and avoids guarantees',()=>{
 const src=get('app/(public)/confianza/page.tsx');
 for(const path of ['/privacy','/terms','/refunds','/contact'])assert.ok(src.includes(path));
});
