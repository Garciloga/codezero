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
const {mobileViewportState,nextMobileViewportBaseline,shouldHideMobileDock}=exposed;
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

const baseline=(changes={})=>nextMobileViewportBaseline({
 baselineHeight:800,baselineWidth:390,layoutHeight:800,visibleHeight:800,width:390,...changes
});

test('F3 viewport: blur while IME is visible preserves unoccluded baseline',()=>{
 assert.deepEqual(baseline({layoutHeight:530,visibleHeight:530}),{height:800,width:390});
});

test('F3 viewport: focus switching cannot restore the dock over the keyboard',()=>{
 const gap=baseline({layoutHeight:530,visibleHeight:530});
 const next=mobileViewportState({
  layoutHeight:530,visibleHeight:530,offsetTop:0,scale:1,
  baselineHeight:gap.height,editing:true
 });
 assert.equal(next.keyboard,true);
});

test('F3 viewport: near-full visual recovery releases old baseline',()=>{
 assert.deepEqual(baseline({layoutHeight:780,visibleHeight:779}),{height:780,width:390});
});

test('F3 viewport: orientation width change resets the reference height',()=>{
 assert.deepEqual(baseline({width:730,layoutHeight:410,visibleHeight:410}),{height:410,width:730});
});

test('F3 viewport: toolbar movement without editing does not manufacture an IME',()=>{
 const ref=baseline({layoutHeight:735,visibleHeight:735});
 assert.equal(ref.height,800);
 assert.equal(mobileViewportState({
  layoutHeight:735,visibleHeight:735,offsetTop:0,scale:1,
  baselineHeight:ref.height,editing:false
 }).keyboard,false);
});

test('F3 viewport: late browser expansion updates to the greater usable height',()=>{
 assert.deepEqual(baseline({layoutHeight:860,visibleHeight:860}),{height:860,width:390});
});

test('F3 viewport: invalid new geometry does not corrupt baseline reference',()=>{
 assert.deepEqual(baseline({width:NaN}),{height:800,width:390});
 assert.deepEqual(baseline({visibleHeight:-1}),{height:800,width:390});
});

const dock=(changes={})=>shouldHideMobileDock({
 keyboard:false,previousKeyboard:false,editing:false,
 baselineHeight:800,visibleHeight:800,width:390,...changes
});

test('F3 dock: blur with visible IME keeps bottom navigation hidden',()=>{
 assert.equal(dock({previousKeyboard:true,visibleHeight:520}),true);
});

test('F3 dock: focus transfer with visible IME remains hidden',()=>{
 assert.equal(dock({keyboard:true,previousKeyboard:true,editing:true,visibleHeight:520}),true);
});

test('F3 dock: actual viewport recovery reveals bottom navigation',()=>{
 assert.equal(dock({previousKeyboard:true,visibleHeight:800}),false);
 assert.equal(dock({previousKeyboard:true,visibleHeight:740}),false);
});

test('F3 dock: unrelated viewport resize never fakes an open keyboard',()=>{
 assert.equal(dock({previousKeyboard:false,visibleHeight:520}),false);
 assert.equal(dock({editing:true,previousKeyboard:false,visibleHeight:520}),false);
});

test('F3 dock: landscape and invalid geometry do not keep dock hidden',()=>{
 assert.equal(dock({keyboard:true,previousKeyboard:true,width:960,visibleHeight:520}),false);
 assert.equal(dock({previousKeyboard:true,visibleHeight:NaN}),false);
});
