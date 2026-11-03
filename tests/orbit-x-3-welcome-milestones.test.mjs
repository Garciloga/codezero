import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('welcome is account-scoped with persisted dismissal and cannot opt users into notifications or biometrics',()=>{
 const component=read('app/components/orbit-welcome-wizard.tsx');
 assert.match(component,/welcome:v3:'\+userId/);
 assert.match(component,/localStorage\.setItem/);
 assert.match(component,/fetch\('\/api\/welcome-preferences'/);
 assert.match(component,/setOpen\(requested\)/);
 assert.match(component,/createPortal\(<dialog/);
 assert.match(component,/completed:true,goal/);
 assert.match(read('app/components/onboarding-navigation.tsx'),/welcomePending&&/);
 assert.match(component,/Omitir por ahora/);
 assert.match(component,/href="\/profile"/);
 assert.doesNotMatch(component,/createAdminSupabase|subscribe|requestPermission|POST_NOTIFICATIONS/);
 assert.match(read('app/inicio/page.tsx'),/userId=\{user\.id\}/);
});
test('microinteractions require explicit tap, reduced-motion, and real completion status',()=>{
 const feedback=read('app/components/orbit-milestone-feedback.tsx');
 assert.match(feedback,/navigator\.vibrate\?\.\(28\)/);
 assert.match(feedback,/prefers-reduced-motion: reduce/);
 assert.match(feedback,/kind:'submitted'\|'approved'/);
 assert.match(feedback,/celebrate&&/);
 const positions=read('app/positions/page.tsx');
 const role=read('app/role-training/page.tsx');
 assert.match(positions,/params\.result==='saved'\|\|params\.result==='passed'/);
 assert.match(role,/params\.result==='saved'\|\|params\.result==='diploma'/);
 assert.doesNotMatch(feedback,/\+10 puntos|racha de 7 días/i);
});
