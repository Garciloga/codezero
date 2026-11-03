import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';
import {
  availableHomeViews, resolveHomeView, personStatus, sortByAttention, statusCounts, assignedProgressSummary, lessonProgress,
  heatBand, competencyHeatmap, oneOnOneScript, returnSummary, progressByGroup,
  radarPoints, radarAxis, greeting,
} from '../lib/home-dashboard.ts';

const navHrefs=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[1]));
const navLabels=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[0]));
test('views follow organization and platform roles', () => {
  assert.deepEqual(availableHomeViews({}), ['alumno']);
  assert.deepEqual(availableHomeViews({orgRole: 'learner'}), ['alumno']);
  assert.deepEqual(availableHomeViews({orgRole: 'learner', canViewTeams: true}), ['alumno', 'manager']);
  assert.deepEqual(availableHomeViews({orgRole: 'supervisor'}), ['alumno', 'manager']);
  assert.deepEqual(availableHomeViews({orgRole: 'admin'}), ['alumno', 'manager', 'empresa']);
  assert.deepEqual(availableHomeViews({platformRole: 'owner'}), ['alumno', 'admin']);
  assert.deepEqual(availableHomeViews({platformRole: 'user'}), ['alumno']);
});

test('requested view is honored only when allowed', () => {
  assert.equal(resolveHomeView('admin', ['alumno']), 'alumno');
  assert.equal(resolveHomeView('admin', ['alumno', 'admin']), 'admin');
  assert.equal(resolveHomeView(undefined, ['alumno', 'manager', 'empresa']), 'empresa');
  assert.equal(resolveHomeView(['manager'], ['alumno', 'manager']), 'manager');
  assert.equal(resolveHomeView('nada', ['alumno']), 'alumno');
});

test('traffic light requires a verifiable alert or overdue work, never low completion alone', () => {
  assert.equal(personStatus({total: 0, percent: null, alert: null}), 'none');
  assert.equal(personStatus({total: 4, percent: 100, alert: null}), 'ok');
  assert.equal(personStatus({total: 4, percent: 75, alert: 'Proyecto por corregir'}), 'warn');
  assert.equal(personStatus({total: 4, percent: 50, alert: null}), 'ok');
  assert.equal(personStatus({total: 4, percent: 25, alert: null}), 'ok');
  assert.equal(personStatus({total: 4, percent: 25, alert: null,overdue:1}), 'risk');
  assert.equal(personStatus({total: 4, percent: 90, alert: 'Examen no aprobado'}), 'risk');
  const people = [
    {display_name: 'B', total: 4, percent: 100, alert: null},
    {display_name: 'A', total: 4, percent: 10, alert: null},
    {display_name: 'C', total: 0, percent: null, alert: null},
    {display_name: 'D', total: 4, percent: 50, alert: null},
  ];
  assert.deepEqual(sortByAttention(people).map(p => p.display_name), ['A', 'D', 'B', 'C']);
  assert.deepEqual(statusCounts(people), {ok: 3, warn: 0, risk: 0, unknown: 0, none: 1});
});

test('unmeasured assignments cannot masquerade as no assignments or zero progress', () => {
  const missing = {total: 3, percent: null, alert: null};
  assert.equal(personStatus(missing), 'unknown');
  assert.equal(personStatus({total: 0, percent: null, alert: null}), 'none');
  assert.equal(personStatus({total: 3, percent: 0, alert: null}), 'ok');
  assert.equal(personStatus({...missing, alert: 'Examen no aprobado'}), 'risk');
  assert.equal(personStatus({...missing, percent: Number.NaN}), 'unknown');
  assert.equal(personStatus({...missing, percent: 150}), 'unknown');
  assert.deepEqual(
    statusCounts([missing, {total: 0, percent: null, alert: null}, {total: 3, percent: 70, alert: null}]),
    {ok: 1, warn: 0, risk: 0, unknown: 1, none: 1},
  );
  assert.deepEqual(
    sortByAttention([
      {display_name: 'En ritmo', total: 3, percent: 90, alert: null},
      {display_name: 'Desconocida', total: 3, percent: null, alert: null},
      {display_name: 'Sin asignar', total: 0, percent: null, alert: null},
    ]).map(p => p.display_name),
    ['Desconocida', 'En ritmo', 'Sin asignar'],
  );
});

test('unknown progress ordering ignores non-finite and out-of-range values', () => {
  const people = [
    {display_name: 'Zeta', total: 2, percent: -5, alert: null},
    {display_name: 'Beta', total: 2, percent: Infinity, alert: null},
    {display_name: 'Gamma', total: 2, percent: NaN, alert: null},
    {display_name: 'Delta', total: 2, percent: null, alert: null},
    {display_name: 'Alpha', total: 2, percent: 150, alert: null},
  ];
  assert.ok(people.every(person => personStatus(person) === 'unknown'));
  assert.deepEqual(sortByAttention(people).map(person => person.display_name),
    ['Alpha', 'Beta', 'Delta', 'Gamma', 'Zeta']);
  assert.deepEqual(people.map(person => person.display_name),
    ['Zeta', 'Beta', 'Gamma', 'Delta', 'Alpha']);
});

test('company and manager share one measured-progress denominator', () => {
  const team = [
    {total: 4, percent: null},
    {total: 3, percent: 80},
    {total: 2, percent: 0},
    {total: 0, percent: null},
    {total: 1, percent: Number.NaN},
  ];
  assert.deepEqual(assignedProgressSummary(team), {assigned: 4, measured: 2, average: 40});
  assert.deepEqual(assignedProgressSummary([{total: 2, percent: null}]), {assigned: 1, measured: 0, average: null});
  assert.deepEqual(assignedProgressSummary([]), {assigned: 0, measured: 0, average: null});
  const manager = readFileSync('app/inicio/manager-home.tsx', 'utf8');
  assert.match(manager, /assignedProgressSummary\(people\)/);
  assert.doesNotMatch(manager, /p\.percent \?\? 0/);
  assert.match(manager, /Avance no disponible/);
});

test('home does not misreport authorization or data failures as empty enterprises', () => {
  const page = readFileSync('app/inicio/page.tsx', 'utf8');
  assert.match(page, /content = team \? \(\s*<OrbitTeamHome[\s\S]*?<ManagerHome/);
  assert.match(page, /content = team \? \(\s*<OrbitTeamHome[\s\S]*?<CompanyHome/);
  assert.match(page, /unavailable=\{!insight\|\|insight\.errors\.some/);
  assert.doesNotMatch(page, /people: team \? toTeamPeople\(team\.people\) : \[\]/);
});

test('student progress reports unknown instead of fabricating 0% on a read failure', () => {
  const lessons = [{key: 'L1'}, {key: 'L2'}, {key: 'L3'}];
  assert.deepEqual(lessonProgress(lessons, null), {done: null, percent: null});
  assert.deepEqual(lessonProgress(lessons, new Set()), {done: 0, percent: 0});
  assert.deepEqual(lessonProgress(lessons, new Set(['L1', 'L3'])), {done: 2, percent: 67});
  assert.deepEqual(lessonProgress([], new Set()), {done: 0, percent: null});
  const loader = readFileSync('app/inicio/page.tsx', 'utf8');
  const student = readFileSync('app/inicio/student-home.tsx', 'utf8');
  assert.match(loader, /lessonProgress\(program\.lessons, completed\)/);
  assert.match(student, /data\.position\.percent === null/);
  assert.match(student, /data\.position\.done === null/);
  assert.doesNotMatch(student, /\$\{data\.position\.percent\}% de la ruta[^\n]*\? /);
});

test('heat map keeps empty cells empty and averages only real scores', () => {
  assert.equal(heatBand(null), 'empty');
  assert.equal(heatBand(85), 'high');
  assert.equal(heatBand(70), 'mid');
  assert.equal(heatBand(55), 'low');
  assert.equal(heatBand(10), 'gap');
  const map = competencyHeatmap([
    {user_id: '1', display_name: 'Ana', competencies: [{name: 'Negociación', score: 40}, {name: 'Comunicación', score: 90}]},
    {user_id: '2', display_name: 'Luis', competencies: [{name: 'Negociación', score: 60}, {name: 'Comunicación', score: null}]},
  ]);
  assert.deepEqual(map.names, ['Comunicación', 'Negociación']);
  assert.equal(map.rows[1].cells[0].band, 'empty');
  assert.deepEqual(map.averages, [{name: 'Comunicación', average: 90, count: 1}, {name: 'Negociación', average: 50, count: 2}]);
});

test('1:1 script is grounded in the person evidence', () => {
  const s = oneOnOneScript({display_name: 'Ana Torres', percent: 40, completed: 2, pending: 3, strongest: 'Comunicación', weakest: 'Negociación', alert: 'Examen no aprobado'});
  assert.match(s.recognize, /comunicación/);
  assert.equal(s.topics.length, 3);
  assert.match(s.topics[0], /^Examen no aprobado/);
  assert.match(s.question, /negociación/);
  const empty = oneOnOneScript({display_name: 'Luis', percent: null, completed: 0, pending: 0, strongest: null, weakest: null, alert: null});
  assert.match(empty.recognize, /Luis/);
  assert.deepEqual(empty.topics, ['Acuerden la primera actividad y una fecha para revisarla.']);
});

test('return summary never invents money or projections', () => {
  const r = returnSummary([
    {total: 4, completed: 2, percent: 50, competencies: [{name: 'Datos', score: 80}, {name: 'Negociación', score: 40}]},
    {total: 2, completed: 2, percent: 100, competencies: [{name: 'Datos', score: 60}]},
    {total: 0, completed: 0, percent: null, competencies: []},
  ]);
  assert.equal(r.peopleWithAssignments, 2);
  assert.equal(r.completed, 4);
  assert.equal(r.total, 6);
  assert.equal(r.average, 75);
  assert.deepEqual(r.competencies.map(c => [c.name, c.average]), [['Datos', 70], ['Negociación', 40]]);
  assert.doesNotMatch(r.summary, /\$|MXN|ahorro|proyecci/i);
  assert.match(returnSummary([]).summary, /Aún no hay/);
});

test('company average excludes missing progress instead of reporting false 0%', () => {
  const missing = {total: 4, completed: 0, percent: null, competencies: []};
  const measured = {total: 4, completed: 2, percent: 50, competencies: []};
  const report = returnSummary([measured, missing]);
  assert.equal(report.peopleWithAssignments, 2);
  assert.equal(report.average, 50);
  assert.match(report.summary, /50% de avance promedio/);
  assert.match(report.summary, /entre 1 de 2 personas con datos/);
  assert.doesNotMatch(report.summary, /25% de avance promedio/);

  const unknown = returnSummary([missing]);
  assert.equal(unknown.average, null);
  assert.match(unknown.summary, /avance promedio aún no disponible/);
  assert.doesNotMatch(unknown.summary, /0% de avance promedio/);

  const trulyZero = returnSummary([{...missing, percent: 0}]);
  assert.equal(trulyZero.average, 0);
  assert.match(trulyZero.summary, /0% de avance promedio/);

  const invalid = returnSummary([{...missing, percent: Number.NaN}, {...missing, percent: Infinity}]);
  assert.equal(invalid.average, null);
});

test('progress groups by job title', () => {
  assert.deepEqual(progressByGroup([
    {job_title: 'CSM', percent: 50, total: 2},
    {job_title: 'CSM', percent: 100, total: 2},
    {job_title: null, percent: null, total: 0},
  ]), [{name: 'CSM', people: 2, percent: 75}, {name: 'Sin puesto', people: 1, percent: null}]);
});

test('invalid competency grades are unknown, not false averages or chart values', () => {
  for (const invalid of [-1, 101, NaN, Infinity, -Infinity]) assert.equal(heatBand(invalid), 'empty');
  assert.equal(heatBand(0), 'gap');
  assert.equal(heatBand(100), 'high');
  const people = [
    {user_id: '1', display_name: 'Ana', competencies: [{name: 'Calidad', score: 80}, {name: 'Proceso', score: 0}]},
    {user_id: '2', display_name: 'Beto', competencies: [{name: 'Calidad', score: NaN}, {name: 'Proceso', score: Infinity}]},
    {user_id: '3', display_name: 'Caro', competencies: [{name: 'Calidad', score: 101}, {name: 'Proceso', score: -30}]},
  ];
  const heat = competencyHeatmap(people);
  assert.deepEqual(heat.averages, [{name: 'Calidad', average: 80, count: 1}, {name: 'Proceso', average: 0, count: 1}]);
  assert.deepEqual(heat.rows[1].cells.map(c => c.score), [null, null]);
  assert.deepEqual(heat.rows[2].cells.map(c => c.score), [null, null]);
  const report = returnSummary(people.map((p) => ({
    total: 1, completed: 0, percent: 0, competencies: p.competencies,
  })));
  assert.deepEqual(report.competencies.map(c => [c.name, c.average, c.people]), [['Calidad', 80, 1], ['Proceso', 0, 1]]);
  assert.doesNotMatch(report.summary, /NaN|Infinity/);
});

test('progress by job excludes invalid measurements and retains genuine zero', () => {
  const report = progressByGroup([
    {job_title: 'CSM', total: 2, percent: 0},
    {job_title: 'CSM', total: 2, percent: 100},
    {job_title: 'CSM', total: 3, percent: NaN},
    {job_title: 'CSM', total: 1, percent: Infinity},
    {job_title: 'CSM', total: 1, percent: 105},
    {job_title: 'Analista', total: 1, percent: -5},
  ]);
  assert.deepEqual(report, [
    {name: 'CSM', people: 5, percent: 50},
    {name: 'Analista', people: 1, percent: null},
  ]);
  const unmeasured = oneOnOneScript({
    display_name: 'Ana', percent: 150, completed: 0, pending: 0,
    strongest: null, weakest: null, alert: null,
  });
  assert.deepEqual(unmeasured.topics, ['Acuerden la primera actividad y una fecha para revisarla.']);
});

test('radar geometry is bounded and starts at the top', () => {
  assert.equal(radarPoints([1, 1, 1, 1], 10, 50, 50), '50,40 60,50 50,60 40,50');
  assert.equal(radarPoints([2, -1], 10, 0, 0), '0,-10 0,0');
  assert.deepEqual(radarAxis(0, 4, 10, 50, 50), {x: 50, y: 40, anchor: 'middle'});
  assert.equal(radarAxis(1, 4, 10, 50, 50).anchor, 'start');
  assert.equal(radarAxis(3, 4, 10, 50, 50).anchor, 'end');
});

test('greeting follows Mexico City time', () => {
  assert.equal(greeting(new Date('2026-10-12T03:00:00Z')), 'Buenas noches');
  assert.equal(greeting(new Date('2026-10-11T15:00:00Z')), 'Buenos días');
  assert.equal(greeting(new Date('2026-10-11T21:00:00Z')), 'Buenas tardes');
});

test('home page uses only real data and keeps private links unprefetched', () => {
  const files = ['app/inicio/page.tsx', 'app/inicio/student-home.tsx', 'app/inicio/manager-home.tsx', 'app/inicio/company-home.tsx', 'app/inicio/platform-home.tsx'];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /Math\.random|lorem|Mariana|Jorge Ruiz/i, f);
    for (const link of s.match(/<Link\b[^>]*>/g) ?? []) assert.match(link, /prefetch=\{false\}/, f);
  }
});

test('new home is private, counted as dashboard usage and linked from navigation', async () => {
  const {usageSection} = await import('../lib/platform-usage.ts');
  assert.equal(usageSection('/inicio?vista=manager&persona=x'), 'dashboard');
  assert.match(readFileSync('next.config.ts', 'utf8'), /source: "\/inicio\/:path\*", headers: privateHeaders/);
  assert.match(readFileSync('app/robots.ts', 'utf8'), /"\/inicio"/);
  assert.ok(navHrefs().some(h => h.split('?')[0] === '/inicio'), 'Inicio is linked from the navigation');
  assert.match(readFileSync('app/(public)/login/page.tsx', 'utf8'), /router\.push\("\/inicio"\)/);
});

test('student home distinguishes unreadable counts from verified zero', () => {
  const loader = readFileSync('app/inicio/page.tsx', 'utf8');
  const student = readFileSync('app/inicio/student-home.tsx', 'utf8');

  // A failed notice query is not equivalent to zero unread notices.
  assert.match(loader, /optional\(loadNotices, null\)/);
  assert.match(loader, /unread: notices === null \? null : unread\.length/);
  assert.match(student, /data\.unread === null \? 'Avisos no disponibles'/);
  assert.match(student, /data\.unread === null \? 'No pudimos consultar tus avisos/);

  // A successful zero count remains zero, but a failed certificate read remains unknown.
  assert.match(loader, /return count \?\? 0;\s*\}, null\)/);
  assert.match(student, /data\.certificates === null \? 'Certificados no disponibles'/);
  assert.match(student, /data\.certificates \?\? '—'/);
  assert.match(student, /data\.certificates === null \? 'No pudimos consultar tus certificados/);
});

test('role dashboards distinguish unavailable evidence and expose heat-map values to assistive technology', () => {
  const student = readFileSync('app/inicio/student-home.tsx', 'utf8');
  const manager = readFileSync('app/inicio/manager-home.tsx', 'utf8');
  const admin = readFileSync('app/inicio/platform-home.tsx', 'utf8');
  assert.ok(student.includes("graded.length ? 'Sin brechas medidas contra tu puesto'"));
  assert.ok(student.includes("'Aún no hay evidencia revisada para evaluar brechas frente a tu puesto.'"));
  assert.ok(manager.includes("aria-label={`\u0024{r.display_name}, \u0024{translate(c.name)}: \u0024{c.score === null ? 'sin evaluación'"));
  assert.ok(admin.includes("data.visits === null ? 'No pudimos consultar las visitas"));
  assert.ok(admin.includes("data.newUsers === null ? 'Nuevos usuarios: dato no disponible'"));
});

test('enterprise license lookup fails visibly rather than inventing an inactive contract', () => {
  const loader = readFileSync('app/inicio/page.tsx', 'utf8');
  const enterprise = readFileSync('app/inicio/company-home.tsx', 'utf8');
  assert.match(loader, /type ContractLoad = \{state: 'active' \| 'inactive' \| 'unavailable'/);
  assert.match(loader, /if \(error\) throw error;/);
  assert.match(loader, /if \(!Number\.isSafeInteger\(seatLimit\) \|\| seatLimit < 1\) throw/);
  assert.match(loader, /state: 'unavailable', contract: null/);
  assert.match(loader, /contractState: contractLoad\.state/);
  assert.match(enterprise, /data\.contractState === 'unavailable'/);
  assert.match(enterprise, /role="status">No pudimos consultar las licencias/);
  assert.match(enterprise, /No hay un contrato de licencias activo para esta empresa/);
});

test('student competency dashboard handles fewer than three measured axes accessibly', () => {
  const student = readFileSync('app/inicio/student-home.tsx', 'utf8');
  assert.match(student, /graded\.length >= 3/);
  assert.match(student, /axes=\{graded\.map/);
  assert.doesNotMatch(student, /axes=\{data\.competencies\.map/);
  assert.match(student, /\) : graded\.length \? \(/);
  assert.match(student, /<table className="inicio-compact-table">/);
  assert.match(student, /<caption className="sr-only">Competencias con evidencia revisada<\/caption>/);
  const css = readFileSync('app/inicio/inicio.css', 'utf8');
  assert.match(css, /\.inicio-table table\.inicio-compact-table\{min-width:0;table-layout:fixed\}/);
  assert.match(student, /<th scope="row">\{c\.name\}<\/th>/);
  assert.match(student, /c\.expected === null \? '—'/);
});

test('role summaries never claim team health or certificates without evidence', () => {
  const manager = readFileSync('app/inicio/manager-home.tsx', 'utf8');
  const company = readFileSync('app/inicio/company-home.tsx', 'utf8');
  const student = readFileSync('app/inicio/student-home.tsx', 'utf8');
  // Empty teams and teams without assignments must not be called healthy.
  assert.match(manager, /people\.length === 0 \? 'Todavía no hay personas en tu equipo\.'/);
  assert.match(manager, /counts\.none === people\.length \? 'Aún no hay formación asignada al equipo\.'/);
  assert.match(manager, /No hay alertas registradas por ahora/);
  assert.doesNotMatch(manager, /Tu equipo va en ritmo/);
  // A low relative score alone cannot establish a gap against a role expectation.
  assert.doesNotMatch(company, /<span className="inicio-kpi-label">Mayor oportunidad/);
  assert.match(company, /report\.peopleWithAssignments/);
  // Zero, one, multiple and unavailable certificates have distinct UX copy.
  assert.match(student, /data\.certificates === 0 \? 'Aún no tienes certificados\./);
  assert.match(student, /data\.certificates === 1 \? 'Certificado obtenido/);
  assert.match(student, /data\.certificates === null \? 'No pudimos consultar tus certificados/);
});

test('company charts expose numeric evidence and do not render unknown values as zero', () => {
  const company = readFileSync('app/inicio/company-home.tsx','utf8');
  const css = readFileSync('app/inicio/inicio.css','utf8');
  assert.match(company, /g\.percent === null[\s\S]*?Avance pendiente de medición/);
  assert.match(company, /role="progressbar" aria-label=\{g\.name\} aria-valuemin=\{0\} aria-valuemax=\{100\} aria-valuenow=\{g\.percent\}/);
  assert.match(company, /role="progressbar" aria-label=\{c\.name\} aria-valuemin=\{0\} aria-valuemax=\{100\} aria-valuenow=\{c\.average\}/);
  assert.doesNotMatch(company, /width: `\$\{g\.percent \?\? 0\}%`/);
  assert.match(css, /\.inicio-meter>\.inicio-bar,\.inicio-meter>\.inicio-meter-unknown/);
});

test('competency heatmap scrolling and scores have keyboard and screen reader affordances', () => {
  const manager = readFileSync('app/inicio/manager-home.tsx','utf8');
  const css = readFileSync('app/inicio/inicio.css','utf8');
  assert.match(manager, /className="inicio-table" role="region" aria-label="Tabla de competencias desplazable" tabIndex=\{0\}/);
  assert.match(manager, /aria-label=\{`\$\{r\.display_name\}, \$\{translate\(c\.name\)\}:/);
  assert.match(manager, /aria-label=\{`\$\{translate\(a\.name\)\}: \$\{a\.average === null/);
  assert.match(css, /\.inicio \[tabindex="0"\]:focus-visible/);
});

test('admin marketing shortcut points to an existing owner-only draft and never to a missing route', () => {
  const home = readFileSync('app/inicio/platform-home.tsx','utf8');
  const draft = readFileSync('app/admin/marketing/news-drafts/page.tsx','utf8');
  assert.match(home, /data\.isOwner && <Link prefetch=\{false\} className="inicio-btn ghost" href="\/admin\/marketing\/news-drafts">/);
  assert.doesNotMatch(home, /href="\/admin\/marketing"/);
  assert.match(draft, /await requireOwner\(user\.id\)/);
});

