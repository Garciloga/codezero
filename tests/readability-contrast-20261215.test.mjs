import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const lum=hex=>hex.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
test('embedded hero badge owns a readable foreground rather than inheriting white',()=>{
 const orbit=read('app/components/orbit-surface.module.css');
 const hub=read('app/inicio/orbit-action-hub.module.css');
 assert.ok(!orbit.includes('.hero :is(h1,h2,p,span){color:inherit}'));
 assert.match(hub,/background:#e3f0ea; color:#153b2f; -webkit-text-fill-color:currentColor/);
 assert.ok(contrast('#153b2f','#e3f0ea')>=4.5);
 assert.ok(contrast('#09634d','#e3f0ea')>=4.5);
 assert.match(hub,/background:Canvas;color:CanvasText;border-color:CanvasText/);
});
test('status labels and input placeholders remain readable',()=>{
 assert.match(read('app/app-mercury.css'),/opacity: 1; \/\* Status text/);
 assert.match(read('app/ui/ui.css'),/--gui-placeholder: #556860/);
 for(const bg of ['#fffefb','#eef2f0'])assert.ok(contrast('#556860',bg)>=4.5);
 assert.ok(contrast('#86a096','#12211c')>=4.5);
});
test('mobile dock labels can wrap instead of being cut off',()=>{
 const css=read('app/journey-emerald-identity.css');
 assert.ok(css.includes('white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;'));
 assert.ok(css.includes('overflow:visible!important;text-overflow:clip!important;text-align:center!important;'));
});
