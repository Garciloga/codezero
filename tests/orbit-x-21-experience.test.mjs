import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('1: compact mobile header preserves navigation trigger and safe-area',()=>{
 const css=read('app/orbit-x-21-experience.css');
 const shell=read('app/components/vivo-shell.tsx');
 assert.match(shell,/data-mobile-compact=\{compactHeader\?"true":undefined\}/);
 assert.match(css,/position:sticky;top:0/);
 assert.match(css,/safe-area-inset-top/);
 assert.match(css,/vivo-mobile-navigation>summary/);
});
test('5: team aggregate uses authorized people only and retains personal switch',()=>{
 const home=read('app/inicio/orbit-team-home.tsx');
 assert.match(home,/const measurable=people\.filter/);
 assert.match(home,/unavailable&&/);
 assert.match(home,/Mi avance personal/);
 assert.match(home,/Avance por equipo/);
 assert.doesNotMatch(home,/createAdminSupabase|\.from\(/);
});
test('6: device-only draft recovery is account-scoped, expiring and not uploaded',()=>{
 const c=read('app/components/draft-autosave.tsx');
 assert.match(c,/garciloga:draft:v1:/);
 assert.match(c,/userId\+':/);
 assert.match(c,/24\*60\*60\*1000/);
 assert.match(c,/localStorage\.setItem/);
 assert.match(c,/Recuperar borrador/);
 assert.doesNotMatch(c,/fetch\(|indexedDB|createAdminSupabase/);
 for(const file of ['app/positions/page.tsx','app/role-training/page.tsx','app/learn/draft-practice/page.tsx'])
  assert.match(read(file),/DraftAutosave/,file);
});
test('7-8: shorter transition, cancellable notices and bounded permission-filtered search',()=>{
 assert.match(read('app/components/page-motion.tsx'),/duration:180/);
 const search=read('app/components/navigation-search.tsx');
 assert.match(search,/useDeferredValue/);
 assert.match(search,/groups\.flatMap/);
 assert.match(search,/\.slice\(0,10\)/);
 const bell=read('app/components/notification-bell.tsx');
 const coalescer=read('lib/notification-request-coalescer.mjs');
 assert.match(bell,/requestNotificationFeed/);
 assert.match(coalescer,/controller\.abort\(\)/);
});
test('9: help stays above mobile dock and avoids covering active editing',()=>{
 const c=read('app/components/support-launcher.tsx');
 assert.match(c,/editing\|\|otherModal/);
 assert.match(c,/ResizeObserver/);
 const css=read('app/orbit-x-21-experience.css');
 assert.match(css,/--support-size:42px/);
 assert.match(read('app/support-launcher.css'),/support-dock-height/);
});
test('10: notifications are grouped without new data sources or visibility expansion',()=>{
 const page=read('app/notifications/page.tsx');
 assert.match(page,/actionCenter\(d\.notices,vista\)/);
 assert.match(page,/noticeGroups/);
 assert.match(page,/Acciones y seguimiento/);
 assert.match(page,/\/api\/notifications/);
 assert.doesNotMatch(page,/createAdminSupabase/);
});
