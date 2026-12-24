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
 assert.match(entry,/<Checada organizationId=\{organizationId\} employeeId=\{employeeId\} compact/);
 assert.match(entry,/showTeam=\{\['owner','admin','manager','supervisor'\]/);
 assert.match(paid,/\/api\/v1\/employees\/me\/shift-status\?organizationId=/);
 assert.match(paid,/\/api\/v1\/punches/);
 assert.match(paid,/const send = useCallback/);
 assert.match(paid,/if \(compact\) return/);
 for(const action of ['CLOCK_IN','BREAK_START','BREAK_END','CLOCK_OUT'])assert.ok(paid.includes('punch("'+action+'"'));
 assert.match(paid,/attestation: \{ \.\.\.ans/);
 assert.match(paid,/legacyQueueKey = `tt-queue:\$\{organizationId\}/);
 assert.match(paid,/queueKey = `\$\{legacyQueueKey\}:\$\{employeeId\}/);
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


test('Emerald Command presents paid and Free attendance with the same responsive glass layout',()=>{
 const icon=read('app/components/line-icon.tsx');
 assert.match(paid,/className=\{s\.jornadaPulseHero\}/);
 assert.match(free,/className=\{s\.jornadaPulseHero\}/);
 assert.match(css,/\.jornadaPulseHero\{[\s\S]*?grid-template-areas:"intro status action" "intro timer action"/);
 assert.match(css,/@media\(max-width:1299px\)/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/\.jornadaPulse \.homeClockFooter\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 assert.match(css,/prefers-reduced-transparency:reduce/);
 for(const key of ['checkin','checkout','break','resume']){
  assert.ok(icon.includes(key+':'),'missing '+key+' icon');
 }
 // The existing state-machine and session-derived timers remain the only time sources.
 assert.match(paid,/open \? hms\(seconds\) : "00:00:00"/);
 assert.match(free,/elapsed\(session,now\)/);
 assert.match(paid,/disabled=\{busy \|\| !status\}/);
 assert.match(paid,/attest && st === "WORKING"/);
 assert.match(free,/disabled=\{busy\}/);
});


test('Emerald Command shortcuts have distinct modern icons and unchanged authorized routes',()=>{
 const icons=read('app/components/line-icon.tsx');
 assert.match(icons,/["']attendance-overview["']:CalendarCheck2/);
 assert.match(icons,/["']team-connection["']:Network/);
 assert.match(paid,/<LineIcon kind="attendance-overview" size=\{20\}\/><\/span><span>\{t\("Mi asistencia"\)\}<\/span>/);
 assert.match(paid,/<LineIcon kind="team-connection" size=\{20\}\/><\/span><span>\{t\("Mi equipo"\)\}<\/span>/);
 assert.match(paid,/\/asistencia\?empresa=/);
 assert.match(paid,/showTeam && <Link href=\{'\/asistencia\/equipo\?empresa='/);
});

test('Command Center shares real timeline and bento without fabricated attendance',()=>{
 const command=read('app/asistencia/jornada-command.tsx');
 const pocket=read('app/mobile/mobile-workday.tsx');
 for(const source of [paid,free]){
  assert.ok(source.includes('<JornadaTimeline'));
  assert.ok(source.includes('<JornadaBento>'));
 }
 assert.ok(paid.includes('shift={status?.shift}'));
 assert.ok(paid.includes('status.workedMinutesSoFar'));
 assert.ok(paid.includes('status.alerts.map'));
 assert.ok(paid.includes('presenceEnabled &&'));
 assert.ok(!paid.includes('>Presencia verificada<'));
 assert.ok(free.includes('session.clock_in_at'));
 assert.ok(free.includes('session.break_started_at'));
 assert.ok(free.includes('session.clock_out_at'));
 assert.ok(command.includes('El avance del turno no equivale a horas trabajadas.'));
 assert.ok(command.includes('end>start'));
 assert.ok(command.includes('Math.min(100,Math.max(0,'));
 assert.ok(css.includes('grid-template-areas:"intro status" "timer timeline" "action action"'));
 assert.ok(css.includes('@container (max-width:480px)'));
 assert.ok(pocket.includes('<InicioTimeClock'));
 assert.ok(read('app/asistencia/overtime-request.tsx').includes('id="solicitudes-horas-extra"'));
});

test('Command Center uses the authorized status response for week and recent accepted marks',()=>{
 const api=read('app/api/v1/employees/[id]/shift-status/route.ts');
 const command=read('app/asistencia/jornada-command.tsx');
 assert.ok(api.includes('canAccessEmployeeAttendance(a, employeeId)'));
 assert.ok(api.includes('.eq("organization_id", a.org).eq("employee_id", employeeId).eq("work_session_id", open.id).eq("verdict", "ACCEPTED")'));
 assert.ok(api.includes('map(r=>({type:r.type,at:r.recordedAtUtc}))'));
 assert.ok(api.includes('targetMinutes: p.workSchedule.targetWeeklyMinutes'));
 assert.ok(paid.includes('<JornadaWeek {...status.week}/>'));
 assert.ok(command.includes('sin sumar la jornada de hoy'));
 assert.ok(paid.includes('TIEMPO DEL SEGMENTO ACTIVO'));
 assert.ok(css.includes('html[data-appearance="light"]'));
});
