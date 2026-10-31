import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const surface=readFileSync(new URL('../app/components/orbit-surface.module.css',import.meta.url),'utf8');
const hub=readFileSync(new URL('../app/inicio/orbit-action-hub.module.css',import.meta.url),'utf8');
const workspace=readFileSync(new URL('../app/workspace-layout.css',import.meta.url),'utf8');

test('Orbit Inicio responds to workspace width, not just a large Android browser layout viewport',()=>{
  assert.match(workspace,/\.vivo-content\s*\{\s*container-type:inline-size/);
  assert.match(surface,/@container \(max-width:850px\)/);
  assert.match(hub,/@container \(max-width:850px\)/);
  assert.match(surface,/\.heroDesktop\{[\s\S]*?display:flex;flex-direction:column/);
  assert.match(hub,/\.actionHub\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(hub,/\.actionPrimary\{grid-column:1\/-1;grid-row:auto\}/);
  assert.match(hub,/\.midGrid,\.bottomGrid\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test('Mobile progress remains visible as a compact accessible card and all targets remain reachable',()=>{
  assert.match(surface,/\.heroSpotlight\{[\s\S]*?display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
  assert.match(surface,/\.heroSpotlight>a\{grid-column:1\/-1;grid-row:4;min-height:44px\}/);
  assert.match(surface,/@container \(max-width:480px\)/);
  assert.match(surface,/\.heroCopy \.actions\{display:grid;grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(hub,/\.actionCard\{min-width:0;overflow-wrap:anywhere/);
});
