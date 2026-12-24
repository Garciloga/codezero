import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const paid=read('app/asistencia/checada.tsx');
const free=read('app/inicio/free-home-clock.tsx');
const entry=read('app/inicio/time-clock-widget.tsx');
const css=read('app/asistencia/asistencia.module.css');
const inicio=read('app/inicio/inicio.css');
const pkg=JSON.parse(read('package.json'));
const pulse=css.slice(css.lastIndexOf('Vision 3.0 · Jornada Pulse'));
test('shared presentation keeps authorized Free and paid punch engines',()=>{
 for(const source of [paid,free])for(const marker of ['s.jornadaPulse','s.jornadaPulseIntro','<h2>{t("Mi jornada")}</h2>','s.jornadaPulseTimeLabel','s.jornadaPulseLinkIcon','Registrar entrada','Registrar salida','aria-busy={busy}'])assert.ok(source.includes(marker),marker);
 for(const type of ['CLOCK_IN','BREAK_START','BREAK_END','CLOCK_OUT'])assert.ok(paid.includes('punch("'+type+'"'),type);
 for(const type of ['clock_in','break_start','break_end','clock_out'])assert.ok(free.includes("'"+type+"'"),type);
 assert.match(entry,/rpc\('has_module_access'/);
 assert.match(entry,/rpc\('tt_my_context'/);
 assert.match(paid,/\/api\/v1\/punches/);
 assert.match(paid,/shift-status\?organizationId=/);
 assert.match(paid,/if \(compact\) return/);
 assert.match(paid,/attestation: \{ \.\.\.ans/);
 assert.match(free,/\/api\/organizations\/free\/time/);
 assert.match(free,/credentials:'same-origin'/);
 assert.match(paid,/showTeam && <Link/);
});
test('phone sizes, accent themes, fixed-header anchor and contrast included',()=>{
 assert.match(pulse,/@media\(max-width:420px\)/);
 assert.match(pulse,/@media\(max-width:345px\)/);
 assert.match(pulse,/min-height:48px/);
 assert.match(pulse,/var\(--on-accent\)/);
 assert.match(pulse,/forced-colors:active/);
 assert.match(pulse,/prefers-reduced-motion:reduce/);
 assert.match(inicio,/Jornada Pulse: provide an anchor offset/);
 assert.match(inicio,/scroll-margin-top:calc\(84px \+ env\(safe-area-inset-top,0px\)\)/);
 assert.doesNotMatch(pulse,/!important|@import|url\(|position:\s*fixed|overflow-x:\s*hidden|display:\s*none/);
 for(const source of [css,inicio])assert.equal((source.match(/\{/g)||[]).length,(source.match(/\}/g)||[]).length);
});
test('rendering contract is part of automatic build and visual gates',()=>{
 for(const key of ['prebuild','test:visual'])assert.ok(pkg.scripts[key].includes('jornada-pulse-visual.test.mjs'));
 assert.equal(pkg.scripts['test:jornada:pulse'],'node --test tests/jornada-pulse-visual.test.mjs');
});


test('Emerald Command is translucent over brand art and mobile attendance action cannot stretch vertically',()=>{
 const mobile=css.slice(css.lastIndexOf('Emerald Command · móvil compacto'));
 assert.match(mobile,/linear-gradient\(112deg,rgba\(5,54,40,\.69\)/);
 assert.match(mobile,/backdrop-filter:blur\(9px\)/);
 assert.match(mobile,/@media\(max-width:700px\)/);
 assert.match(mobile,/\.jornadaPulse \.jornadaPulseHero \.homeClockActions\{[\s\S]*?display:flex;flex-direction:column/);
 assert.match(mobile,/height:52px;min-height:52px;max-height:52px/);
 assert.match(mobile,/prefers-reduced-transparency:reduce/);
 assert.match(mobile,/forced-colors:active/);
 assert.doesNotMatch(mobile,/!important|position:\s*fixed|transform:\s*scale\(/);
 for(const action of ['CLOCK_IN','BREAK_START','BREAK_END','CLOCK_OUT'])assert.ok(paid.includes('punch("'+action+'"'));
});

test('Clear Glass exposes Garciloga artwork without hiding attendance content',()=>{
 const clear=css.slice(css.lastIndexOf('/* Clear Glass'));
 const pocket=read('app/mobile/mobile-workday.module.css');
 const wrapper=pocket.slice(pocket.lastIndexOf('/* Jornada Clear Glass'));
 assert.match(clear,/rgba\(5,54,40,\.19\),rgba\(5,30,24,\.12\)/);
 assert.match(clear,/--jp-tile:rgba\(9,58,43,\.12\)/);
 assert.match(clear,/backdrop-filter:none/);
 assert.match(clear,/data-appearance="light"/);
 assert.match(clear,/data-glass-effects="opaque"/);
 assert.match(clear,/prefers-reduced-transparency:reduce/);
 assert.match(clear,/forced-colors:none/);
 assert.match(wrapper,/\.attendance\{\s*background:transparent/);
 assert.match(wrapper,/\.clockSurface\{\s*background:transparent/);
 assert.doesNotMatch(pocket,/color:#fff!important|background:transparent!important/);
 assert.doesNotMatch(clear,/\bopacity\s*:/);
 assert.equal((pocket.match(/\{/g)||[]).length,(pocket.match(/\}/g)||[]).length);
});
