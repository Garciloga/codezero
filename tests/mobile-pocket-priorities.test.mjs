import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Pocket offers four one-at-a-time tasks without removing existing device capabilities',()=>{
 const source=file('app/mobile/mobile-toolkit.tsx');
 assert.match(source,/useState<"learn"\|"capture"\|"scan"\|"voice">\("learn"\)/);
 for(const id of ['learn','capture','scan','voice'])
  assert.match(source,new RegExp('activePocket==="'+id+'"&&\\s*<section className="mobile-lab-card"'));
 assert.match(source,/aria-pressed=\{activePocket===id\}/);
 assert.match(source,/aria-controls="mobile-pocket-panel"/);
 assert.match(source,/id="mobile-pocket-panel"/);
 for(const section of ['calendar-title','simulation-title','biometric-title','native-tools-title','native-title'])
  assert.ok(source.includes('aria-labelledby="'+section+'"'),section);
 assert.match(source,/MOBILE_CAPABILITIES\.map/);
 assert.match(source,/Record.*permission|consent|estado|Sin transcripci[oó]n|Sin reconocimiento facial/is);
});

test('switching actions releases in-use camera or microphone, rather than hiding active recording',()=>{
 const source=file('app/mobile/mobile-toolkit.tsx');
 assert.match(source,/if\(activePocket==="scan"&&qrScanning\)stopQR\(\)/);
 assert.match(source,/if\(activePocket==="voice"&&recording\)/);
 assert.match(source,/recorderRef\.current\?\.stop\(\)/);
 assert.match(source,/setRecording\(false\)/);
 assert.match(source,/onClick=\{\(\)=>choosePocket\(id\)\}/);
});

test('personal notes and support remain discoverable but no longer dominate first viewport',()=>{
 const source=file('app/mobile/mobile-toolkit.tsx');
 assert.match(source,/<details className="mobile-pocket-more">/);
 assert.match(source,/Mis avisos, notas y soporte/);
 assert.match(source,/onToggle=\{event=>setUpdatesOpen\(event\.currentTarget\.open\)\}/);
 assert.match(source,/\{updatesOpen&&<div className="mobile-pocket-detail-content">/);
 assert.match(source,/<MobileNotices\/>/);
 assert.match(source,/<PrivateMobileNotes accountId=\{accountId\}\/>/);
 assert.match(source,/<MobileSupportEvidence requestId=\{supportRequestId\}\/>/);
 assert.match(source,/Más herramientas del dispositivo/);
 assert.match(source,/Estado técnico de las funciones móviles/);
});

test('Pocket link is phone-only and respects the existing emergency release gate',()=>{
 const home=file('app/inicio/orbit-home.tsx');
 const page=file('app/mobile/page.tsx');
 const css=file('app/inicio/pocket-entry.module.css');
 assert.match(home,/!mobileToolboxPaused\(\)/);
 assert.match(home,/href="\/mobile"/);
 assert.match(home,/pocket\.entry/);
 for(const language of ['es','en','pt','fr'])
  assert.match(home,new RegExp(language+':(?:\'|")'));
 assert.match(page,/if\(mobileToolboxPaused\(\)\) redirect\("\/inicio"\)/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/\.entry\{display:none\}/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/:focus-visible/);
});

test('theme modes and accessible targets remain usable on small displays',()=>{
 const css=file('app/mobile/mobile.css');
 assert.match(css,/--(vivo|gds)-surface/);
 assert.match(css,/--(vivo-text|gds-ink)/);
 assert.match(css,/--(vivo|gds)-primary/);
 assert.match(css,/\.mobile-pocket-actions button:focus-visible/);
 assert.match(css,/\.mobile-pocket-more>summary:focus-visible/);
 assert.match(css,/@media\(max-width:370px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)/);
});
