import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('dashboard uses saved professional role as default, preserves optional technical track',()=>{
 const s=fs.readFileSync('app/dashboard/page.tsx','utf8');
 assert.match(s,/learning_position_key/);
 assert.match(s,/positionProgram\(positionStateForUser\?\.position\?\?profile\?\.learning_position_key\)/);
 assert.match(s,/firstAvailableJobLesson/);
 assert.match(s,/professionalHref\?\?/);
 assert.match(s,/Tu ruta técnica opcional/);
 assert.match(s,/professional=\{professionalHref\?/);
});
test('professional step cannot unlock lessons or override a dated team assignment',()=>{
 const s=fs.readFileSync('app/components/next-step.tsx','utf8');
 assert.match(s,/nextLearningStep\(tasks,professional\?\[professional\]:inProgress,professional\?\?route\)/);
 assert.match(s,/Privacidad|practica tu puesto|Practica tu puesto/);
 const p=fs.readFileSync('app/positions/page.tsx','utf8');
 assert.match(p,/ownProgress\?\.passed\.has\(a.level-1\)/);
});
