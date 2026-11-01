import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/components/public-decision-explorer.css');
const component=read('app/components/public-decision-explorer.tsx');
const mobile=css.slice(css.indexOf('/* Prisma public simulator mobile panel overhaul'),css.indexOf('@media(prefers-reduced-motion:reduce)'));

test('public Prisma panel keeps its three-column metrics only where they fit',()=>{
 assert.match(css,/\.ppt-metrics\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(mobile,/@media screen and \(max-width:1100px\)/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-body\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(mobile,/@media screen and \(max-width:600px\)/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-results \.ppt-metrics\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(mobile,/grid-template-areas:"name value" "delta value"/);
});

test('labels, metrics, history and controls cannot collapse into vertical text',()=>{
 assert.match(mobile,/\.public-prisma-tree \.ppt-results \.ppt-metrics span\{[\s\S]*?grid-area:name/);
 assert.match(mobile,/overflow-wrap:normal;word-break:normal;hyphens:none/);
 assert.match(mobile,/white-space:nowrap;font-variant-numeric:tabular-nums/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-presets\{\s*display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-zoom\{[\s\S]*?grid-template-columns:44px minmax\(44px,1fr\) 44px auto/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-results summary\{[\s\S]*?word-break:normal/);
 assert.match(mobile,/\.public-prisma-tree \.ppt-cta\{width:100%;display:grid;grid-template-columns:minmax\(0,1fr\)\}/);
});

test('initial 0-decision state is honest and deltas have a visible meaning',()=>{
 assert.match(component,/commands\.length===0\?t\.choices:state\.events/);
 assert.match(component,/commands\.length===0\?<p className="ppt-empty-history">\{t\.choices\}<\/p>/);
 assert.match(component,/className="ppt-metric-delta" title=\{t\.summary\}>Δ/);
 assert.match(component,/state\.metrics\[k\]-scenario\.initial\[k\]/);
 assert.match(component,/replay\(scenario,commands\)/);
});
