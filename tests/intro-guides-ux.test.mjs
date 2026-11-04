import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {guideIsFinished,finishGuide,reopenGuide,introGuideKey} from '../lib/intro-guides.mjs';
const source=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('guide states are per user and per guide; one finished guide leaves the other pending',()=>{
 const map=new Map();
 const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
 assert.equal(guideIsFinished(storage,'u1','recorrido'),false);
 assert.equal(finishGuide(storage,'u1','recorrido'),true);
 assert.equal(guideIsFinished(storage,'u1','recorrido'),true);
 assert.equal(guideIsFinished(storage,'u1','diagnostico'),false);
 assert.equal(guideIsFinished(storage,'u2','recorrido'),false);
 assert.equal(reopenGuide(storage,'u1','recorrido'),true);
 assert.equal(guideIsFinished(storage,'u1','recorrido'),false);
});
test('malformed or unavailable storage fails closed, never falsely completes',()=>{
 const blocked={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')},removeItem(){throw Error('disabled')}};
 assert.equal(introGuideKey('','recorrido'),null);
 assert.equal(introGuideKey('u','invalid'),null);
 assert.equal(guideIsFinished(blocked,'u','recorrido'),false);
 assert.equal(finishGuide(blocked,'u','recorrido'),false);
});
test('home and mobile menu no longer show two oversized always-on links',()=>{
 const home=source('app/inicio/page.tsx');
 const shell=source('app/components/vivo-shell.tsx');
 const guides=source('app/components/intro-guides.tsx');
 assert.match(home,/<IntroDesktopLinks userId=\{user.id\}\/>/);
 assert.doesNotMatch(home,/className="btn secondary" href="\/primeros-pasos"/);
 assert.match(shell,/<IntroMobileMenu userId=\{userId\}/);
 assert.match(guides,/router.push\('\/inicio'\)/);
 assert.match(guides,/INTRO_GUIDE_IDS.filter/);
});
test('both onboarding pages explicitly offer completion instead of claiming data-derived completion',()=>{
 assert.match(source('app/primeros-pasos/page.tsx'),/<IntroGuideFinish userId=\{account.user.id\} guide="recorrido"/);
 assert.match(source('app/mi-diagnostico/page.tsx'),/<IntroGuideFinish userId=\{account.user.id\} guide="diagnostico"/);
});
