import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const root=process.cwd();
const css=readFileSync(join(root,'app/inicio-legibility-20261024.css'),'utf8');
const layout=readFileSync(join(root,'app/layout.tsx'),'utf8');
const tabs=readFileSync(join(root,'app/components/mobile-tabs.tsx'),'utf8');
const home=readFileSync(join(root,'app/inicio/student-home.tsx'),'utf8');

function relativeLuminance(hex) {
  const digits=hex.replace('#','');
  const values=[0,2,4].map(i=>parseInt(digits.slice(i,i+2),16)/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 0.2126*values[0]+0.7152*values[1]+0.0722*values[2];
}
function contrast(foreground,background) {
  const [bright,dark]=[relativeLuminance(foreground),relativeLuminance(background)].sort((a,b)=>b-a);
  return (bright+0.05)/(dark+0.05);
}

test('light and dark notice badges use readable foregrounds',()=>{
  assert.ok(contrast('#153b2f','#e5f3e9')>=4.5,'light badge must meet 4.5:1');
  assert.ok(contrast('#f0fff6','#204e3e')>=4.5,'dark badge must meet 4.5:1');
  for(const text of ['.inicio-hero .inicio-chip','color:#153b2f !important','color:#f0fff6 !important','opacity:1 !important']){
    assert.ok(css.includes(text),text);
  }
  assert.match(css,/\[data-appearance="dark"\]/);
  assert.match(css,/:not\(\[data-appearance="dark"\]\)/);
});

test('the real learner summary keeps all three badges and CTA without changing their data',()=>{
  for(const label of ['aviso sin leer','certificados','fortalezas comprobadas','Tu siguiente paso']){
    assert.ok(home.includes(label),label);
  }
  assert.match(css,/\.inicio-hero \.inicio-hero-main \.inicio-chips\s*\{\s*display:flex;/);
  assert.ok(css.includes('.inicio-next'));
});

test('mobile dock has five equal columns and does not split Comunidad mid-word',()=>{
  assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(css,/\.garciloga-mobile-tabs a > span\s*\{[^}]*white-space:nowrap;[^}]*overflow-wrap:normal;[^}]*word-break:normal;/s);
  assert.ok(tabs.includes('"Comunidad"'));
  assert.ok(tabs.includes('aria-label={item.label}'));
});

test('native status bar clearance is scoped and desktop layout stays responsive',()=>{
  assert.match(css,/\[data-native-insets="true"\][\s\S]*?padding-top:max\(42px, env\(safe-area-inset-top,0px\)\)/);
  assert.match(css,/@media \(max-width:900px\)/);
  assert.match(css,/@media \(min-width:901px\)/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.match(css,/@media \(prefers-contrast:more\)/);
});

test('the override loads last, after animated brand and glass treatments',()=>{
  const before='import "./garciloga-animation-contrast-hotfix-20261024.css";';
  const after='import "./inicio-legibility-20261024.css";';
  assert.ok(layout.indexOf(before)>=0);
  assert.ok(layout.indexOf(after)>layout.indexOf(before));
});
