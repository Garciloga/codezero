import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {focusModeAvailable} from '../lib/focus-mode.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('focus is available on real answer and deliverable editors, not public pages',()=>{
 for(const route of ['/positions','/learn/draft-practice','/role-training','/simulator'])assert.equal(focusModeAvailable(route),true,route);
 for(const route of ['/', '/inicio', '/privacy', '/profile'])assert.equal(focusModeAvailable(route),false,route);
});
test('mobile offers persistent focus exit without changing persistence of drafts',()=>{
 const shell=read('app/components/vivo-shell.tsx');
 const css=read('app/focus-mode-20261022.css');
 assert.match(shell,/ox3-focus-mobile-control/);
 assert.match(shell,/focusAvailable && <div className="ox3-focus-mobile-control"/);
 assert.match(css,/@media\\(max-width:900px\\)/);
 assert.match(css,/data-focus-mode="on"/);
 assert.match(read('app/components/draft-autosave.tsx'),/24\\*60\\*60\\*1000/);
});
