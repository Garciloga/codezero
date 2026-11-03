import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const w=readFileSync('app/components/orbit-welcome-wizard.tsx','utf8');
test('welcome card can be hidden with a per-account preference separate from progress',()=>{
 assert.match(w,/garciloga:welcome:card-hidden:v1:/);
 assert.match(w,/data-welcome-card-hide/);
 assert.match(w,/!completed&&!cardHidden/);
 assert.match(w,/restoreCard/);
 const hide=w.slice(w.indexOf('const hideCard'),w.indexOf('const restoreCard'));
 assert.doesNotMatch(hide,/setItem\(key/);
});
test('guide stays reachable from Help and the orientation menu',()=>{
 assert.match(readFileSync('app/help/page.tsx','utf8'),/guia=bienvenida/);
 assert.match(readFileSync('app/components/onboarding-navigation.tsx','utf8'),/Ver guía de bienvenida/);
});
