import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Orbit X 3.0 uses real personal data and safe fallbacks',()=>{
 const home=read('app/inicio/orbit-home.tsx');
 assert.match(home,/data-orbit-version="3"/);
 assert.match(home,/data\.evidenceUnavailable\?\[\]:data\.competencies/);
 assert.match(home,/c\.count>=3&&Number\.isInteger\(c\.level\)/);
 assert.match(home,/data\.courses\?\.status==='ready'/);
 assert.match(home,/data\.academic\?\.recent\?/);
 assert.match(home,/data\.unread===null/);
 assert.match(home,/percent===null\?'—':percent\+'%'/);
 assert.match(home,/data\.certificates===null/);
 assert.match(home,/detroidEnabled\(\)/);
 assert.match(home,/route.*does not/i.test(home)?/route.*does not/i:/no estimamos niveles/i);
 assert.doesNotMatch(home,/7 días|\+10 puntos|Alejandra|Mariana|Math\.random/);
 assert.doesNotMatch(home,/createAdminSupabase|\.from\(|fetch\(/);
 for(const anchor of home.match(/<Link\b[^>]*>/g)??[])assert.match(anchor,/prefetch=\{false\}/);
});

test('personal dashboard contains the approved integrated UI, responsive and accessible',()=>{
 const home=read('app/inicio/orbit-home.tsx');
 const css=read('app/inicio/orbit-action-hub.module.css');
 for(const token of ['actionHub','skillGrid','skillRing','shortcutGrid','courseGrid','activityList','prismaPanel','progressTrack'])
  assert.match(home,new RegExp('hub\\.'+token));
 for(const query of ['max-width:1180px','max-width:900px','max-width:620px','max-width:360px','prefers-reduced-motion:reduce'])
  assert.ok(css.includes(query),query);
 assert.match(css,/:focus-visible/);
 assert.match(css,/--hub-paper/);
 assert.match(home,/role="img" aria-label=\{skill\.name/);
 assert.match(home,/Tus competencias/);
 assert.match(home,/Continúa leyendo/);
 assert.match(home,/Actividad reciente/);
 assert.match(home,/Herramientas y análisis detallados/);
 assert.doesNotMatch(home,/href=['"]\/calendar['"]/);
});

test('authorized team and platform screens share the design without widening data scope',()=>{
 const team=read('app/inicio/orbit-team-home.tsx');
 const admin=read('app/inicio/orbit-platform-home.tsx');
 for(const page of [team,admin]){
  assert.match(page,/data-orbit-version="3"/);
  assert.match(page,/hub\.actionHub/);
  assert.match(page,/hub\.actionPrimary/);
  assert.doesNotMatch(page,/createAdminSupabase|\.from\(|fetch\(/);
  for(const anchor of page.match(/<Link\b[^>]*>/g)??[])assert.match(anchor,/prefetch=\{false\}/);
 }
 assert.match(team,/const measurable=people\.filter/);
 assert.match(team,/unavailable&&/);
 assert.match(team,/Avance por equipo/);
 assert.match(admin,/Mi desarrollo/);
});
