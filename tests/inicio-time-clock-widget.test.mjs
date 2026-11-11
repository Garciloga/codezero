import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const home=read('app/inicio/page.tsx');
const entry=read('app/inicio/time-clock-widget.tsx');
const paid=read('app/asistencia/checada.tsx');
const free=read('app/inicio/free-home-clock.tsx');
const route=read('app/api/organizations/free/time/route.ts');
const css=read('app/asistencia/asistencia.module.css');

test('Home attaches a responsive attendance widget above its actual role content',()=>{
 assert.match(home,/import InicioTimeClock from '\.\/time-clock-widget'/);
 assert.ok(home.indexOf('<InicioTimeClock')<home.indexOf('{content ?? <p'));
 assert.match(home,/organizationId=\{orgId\} userId=\{user\.id\}/);
 assert.match(css,/\.homeClockMain/);
 assert.match(css,/@media\(max-width:580px\)/);
});
test('Paid widget reuses existing authorized status, anti-fraud punch and offline sync',()=>{
 assert.match(entry,/rpc\('has_module_access'/);
 assert.match(entry,/rpc\('tt_my_context'/);
 assert.match(entry,/\?\.employee_id/);
 assert.match(entry,/<Checada organizationId=\{organizationId\} compact/);
 assert.match(entry,/showTeam=\{\['owner','admin','manager','supervisor'\]/);
 assert.match(paid,/\/api\/v1\/employees\/me\/shift-status\?organizationId=/);
 assert.match(paid,/\/api\/v1\/punches/);
 assert.match(paid,/const send = useCallback/);
 assert.match(paid,/if \(compact\) return/);
 for(const action of ['CLOCK_IN','BREAK_START','BREAK_END','CLOCK_OUT'])assert.ok(paid.includes('punch("'+action+'"'));
 assert.match(paid,/attestation: \{ \.\.\.ans/);
 assert.match(paid,/queueKey = punchQueueKey\(organizationId,userId\)/);
});
test('Free widget only loads active memberships and never bypasses the Free service-only RPC',()=>{
 assert.match(entry,/free_organization_memberships/);
 assert.match(entry,/\.eq\('user_id',userId\)/);
 assert.match(entry,/\.eq\('active',true\)/);
 assert.match(entry,/free_work_sessions/);
 assert.match(entry,/\.is\('clock_out_at',null\)/);
 assert.match(free,/method:'POST'/);
 assert.match(free,/credentials:'same-origin'/);
 assert.match(free,/Accept:'application\/json'/);
 assert.match(free,/crypto\.randomUUID\(\)/);
 assert.match(route,/p_actor:session\.user\.id/);
 assert.match(route,/req\.headers\.get\('accept'\)\?\.includes\('application\/json'\)/);
 assert.match(route,/session:r\.error\?null:r\.data/);
 assert.match(route,/trustedWorkspaceMutation/);
 for(const action of ['clock_in','break_start','break_end','clock_out'])assert.ok(free.includes("'"+action+"'"));
});
