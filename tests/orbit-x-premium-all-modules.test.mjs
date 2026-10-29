import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/orbit-x-premium-all-modules-20261028.css');
const shell=read('app/components/vivo-shell.tsx');
const nav=read('app/components/mobile-tabs.tsx');

test('mobile bottom dock contains four functional destinations, no duplicate settings',()=>{
  for(const locale of ['es','en','pt','fr']){
    const html=renderMobileTabs({locale,prismaActive:true,coursesEnabled:true,roleTrainingActive:true});
    assert.equal((html.match(/<a /g)??[]).length,4);
    for(const path of ['/inicio?vista=alumno','/courses','/positions','/detroid'])
      assert.ok(html.includes('href="'+path+'"'),path);
    assert.ok(!html.includes('href="/profile"'));
  }
  assert.match(nav,/const showTeams=Boolean\(orgId&&teamTabAllowed\)/);
  assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/safe-area-inset-bottom/);
});

test('avatar menu retains direct profile destination and organization navigation',()=>{
  assert.match(shell,/className="vivo-mobile-profile-shortcut" href="\/profile"/);
  assert.match(shell,/ProfileAvatar name=\{name\} version=\{avatarVersion\} userId=\{userId\}/);
  assert.match(shell,/groups\.map\(\(g\) => \(/);
  assert.match(shell,/teamTabAllowed=\{Boolean\(team\)\}/);
});

test('shared premium layer covers cards, buttons, inputs, reading disclosures and a11y',()=>{
  for(const token of ['.card','.gx-panel','.inicio-card','.gx-dashboard-widget',
    '.published-course-card','.gx-mission','.btn','.gx-button',
    'textarea','select','details.oxp-disclosure','details.oxp-intro',
    'prefers-reduced-motion','forced-colors','focus-visible'])
    assert.ok(css.includes(token),token);
  assert.match(read('app/layout.tsx'),/import "\.\/orbit-x-premium-all-modules-20261028\.css"/);
  assert.doesNotMatch(css,/\.public-site :is\(\.btn/);
});

test('academia, routes and analytics show concise summaries without losing protected content',()=>{
  const courses=read('app/courses/page.tsx');
  const routes=read('app/positions/page.tsx');
  const training=read('app/role-training/page.tsx');
  const analytics=read('app/analytics/analytics-screen.tsx');
  assert.match(courses,/oxp-empty/);
  assert.match(courses,/Leer no acredita competencias ni emite certificados/);
  assert.match(routes,/className="oxp-disclosure"/);
  assert.match(training,/Cuenta Faro · datos de referencia para las prácticas/);
  assert.match(training,/TRAINING_NOTICE/);
  assert.match(analytics,/Filtros y alcance del análisis/);
  assert.match(analytics,/aria-label="Cambiar alcance"/);
});
