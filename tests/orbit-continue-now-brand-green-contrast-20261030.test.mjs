import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/components/orbit-surface.module.css',import.meta.url),'utf8');
const copy=readFileSync(new URL('../app/inicio/orbit-home.tsx',import.meta.url),'utf8');
const contrast=(a,b)=>{
 const linear=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
  .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
  .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
 const x=linear(a),y=linear(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
};

test('Continue now keeps deep Garciloga green with white text in both light and dark themes',()=>{
 assert.match(copy,/Continuar ahora <LineIcon kind="navigate"/);
 assert.match(css,/\.heroSpotlight>a\{\s*background:#09634d !important;\s*border-color:#09634d !important;\s*color:#ffffff !important;\s*-webkit-text-fill-color:#ffffff !important;/);
 assert.match(css,/\.heroSpotlight>a:is\(:hover,:active\)\{\s*background:#074f3d !important;\s*border-color:#074f3d !important;\s*color:#ffffff !important;/);
 assert.match(css,/\.heroSpotlight>a svg\{\s*color:inherit;\s*stroke:currentColor;/);
 assert.ok(contrast('#09634d','#ffffff')>=4.5,'normal button must pass WCAG AA');
 assert.ok(contrast('#074f3d','#ffffff')>=4.5,'hover button must pass WCAG AA');
});

test('Only the spotlight CTA is changed; forced color users get accessible system colors',()=>{
 // Scope the check to this patch block; later dated patches may follow it in the same module.
 const start=css.indexOf("/* Garciloga · 'Continuar ahora' only.");
 assert.ok(start>=0,'missing targeted regression patch');
 const next=css.indexOf('\n/* ',start+1);
 const tail=css.slice(start,next>start?next:undefined);
 assert.match(tail,/\.heroSpotlight>a\{/);
 assert.ok(tail.length>0,'missing targeted regression patch');
 assert.match(tail,/@media\(forced-colors:active\)/);
 assert.match(tail,/background:Highlight !important;/);
 assert.match(tail,/color:HighlightText !important;/);
 assert.doesNotMatch(tail,/\.heroDesktop\s*\{|\.actionHub\s*\{|grid-template-columns/);
});
