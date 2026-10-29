import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');

test('personal home renders the real role-scoped action hub, not a parallel demo',()=>{
 const file=read('app/inicio/orbit-home.tsx'),route=read('app/inicio/page.tsx');
 assert.match(route,/content=<StudentHome/);
 assert.match(file,/data-action-hub="personal"/);
 for(const name of ['Lo más importante, primero','CONTINÚA DONDE LO DEJASTE','Tus competencias','Accesos rápidos','Actividad reciente','MODO FOCUS']){
  assert.ok(file.includes(name),name);
 }
 assert.match(file,/FocusSession routeHref=\{href\}/);
 assert.match(file,/data\.courses\?\.status==='ready'/);
 assert.match(file,/data\.academic\?\.recent/);
 assert.match(file,/data\.notices\.slice/);
 assert.doesNotMatch(file,/Math\.random\(/);
 assert.doesNotMatch(file,/racha.*7 días/i);
});
test('competencies and course cards never fabricate measurement or certification',()=>{
 const file=read('app/inicio/orbit-home.tsx');
 assert.match(file,/c\.count>=3&&Number\.isInteger\(c\.level\)/);
 assert.match(file,/data\.evidenceUnavailable\?\[\]:data\.competencies/);
 assert.match(file,/c\.level\*25/);
 assert.match(file,/no certificación ni porcentaje de aprendizaje/);
 assert.match(file,/La lectura registrada no equivale a acreditar una competencia/);
 assert.match(file,/percent===null\?'—':percent\+'%'/);
 assert.match(file,/detroidEnabled\(\)/);
});
test('Orbit X hub uses scoped CSS with responsive and reduced motion support',()=>{
 const css=read('app/components/orbit-surface.module.css');
 for(const cls of ['.actionGrid','.actionPrimary','.actionSecondary','.skillsGrid','.skillRing','.activityList','.courseList','.hubColumns'])assert.ok(css.includes(cls),cls);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css, /prefers-reduced-motion:reduce/);
 assert.match(css,/data-action-hub="personal"/);
});
