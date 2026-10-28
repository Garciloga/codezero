import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Execute the actual source, not a copied implementation or a browser mock.
// The viewport geometry function is pure and never reads form field contents.
const input=readFileSync(new URL('../lib/mobile-viewport.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(input,{compilerOptions:{
 target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS
},reportDiagnostics:true});
assert.deepEqual(compiled.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error)??[],[]);
const exposed={};
new Function('exports',compiled.outputText)(exposed);
const {mobileViewportState}=exposed;
const state=(changes={})=>mobileViewportState({
 layoutHeight:800,visibleHeight:800,offsetTop:0,scale:1,baselineHeight:800,editing:false,...changes
});

test('F3 viewport: full height does not imply an open keyboard',()=>{
 assert.deepEqual(state(),{height:800,top:0,keyboard:false});
});

test('F3 viewport: editing and real visual occlusion detect IME',()=>{
 assert.deepEqual(state({editing:true,visibleHeight:520,offsetTop:8}),{height:520,top:8,keyboard:true});
});

test('F3 viewport: visual shrinking without an editor is not a keyboard',()=>{
 assert.equal(state({editing:false,visibleHeight:520}).keyboard,false);
});

test('F3 viewport: minor resize while editing is not treated as a keyboard',()=>{
 assert.equal(state({editing:true,visibleHeight:710}).keyboard,false);
});

test('F3 viewport: after layout resize, retained baseline detects an IME',()=>{
 assert.equal(state({layoutHeight:540,visibleHeight:530,baselineHeight:800,editing:true}).keyboard,true);
});

test('F3 viewport: pinch zoom is not mistaken for an Android keyboard',()=>{
 assert.equal(state({editing:true,visibleHeight:450,scale:1.4}),null);
});

test('F3 viewport: nonfinite and negative geometry is rejected',()=>{
 assert.equal(state({visibleHeight:NaN}),null);
 assert.equal(state({layoutHeight:0}),null);
 assert.equal(state({scale:0}),null);
});

test('F3 viewport: visual offset is rounded and clamped without scrolling the document',()=>{
 assert.deepEqual(state({visibleHeight:680.8,offsetTop:-14}),{height:681,top:0,keyboard:false});
});
