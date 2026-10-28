import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Execute the actual React effect and actual pure geometry module with tiny,
// local browser shims. No Next.js session, external network or device claims.
function loadTypeScript(path,resolve){
 const src=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const result=ts.transpileModule(src,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  jsx:ts.JsxEmit.ReactJSX
 },reportDiagnostics:true});
 assert.equal((result.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
 const exports={};
 new Function('require','exports',result.outputText)(resolve,exports);
 return exports;
}
const geometry=loadTypeScript('lib/mobile-viewport.ts',()=>{throw Error('unexpected import')});

function simulate(run){
 const keys=['window','document','Element','HTMLElement','HTMLInputElement','HTMLTextAreaElement','requestAnimationFrame','cancelAnimationFrame'];
 const old=new Map(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const events=()=>{const handlers=new Map();return {
  addEventListener(k,fn){if(!handlers.has(k))handlers.set(k,new Set());handlers.get(k).add(fn)},
  removeEventListener(k,fn){handlers.get(k)?.delete(fn)},
  emit(k){for(const fn of handlers.get(k)??[])fn()}
 }};
 let nextId=0,cleanup=()=>{};
 const frames=new Map(),style=new Map();
 class Element {}
 class HTMLElement extends Element{
  isContentEditable=false;
  rect={top:10,bottom:45};
  scrollCalls=0;
  getBoundingClientRect(){return this.rect}
  scrollIntoView(){this.scrollCalls++}
 }
 class HTMLInputElement extends HTMLElement{
  type='text';disabled=false;readOnly=false;
 }
 class HTMLTextAreaElement extends HTMLElement{
  disabled=false;readOnly=false;
 }
 const docEvents=events(),winEvents=events(),vpEvents=events();
 const root={dataset:{},style:{
  setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)
 }};
 const doc={...docEvents,documentElement:root,activeElement:null,hidden:false};
 const vp={...vpEvents,height:800,offsetTop:0,scale:1};
 const win={...winEvents,innerHeight:800,innerWidth:390,visualViewport:vp};
 Object.assign(globalThis,{window:win,document:doc,Element,HTMLElement,HTMLInputElement,HTMLTextAreaElement,
  requestAnimationFrame:fn=>{const id=++nextId;frames.set(id,fn);return id},
  cancelAnimationFrame:id=>frames.delete(id)});
 const flush=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn()}};
 const ui=loadTypeScript('app/components/mobile-viewport.tsx',id=>{
  if(id==='react')return {useEffect:fn=>{cleanup=fn()}};
  if(id==='../../lib/mobile-viewport')return geometry;
  throw Error('unrecognized module '+id);
 });
 try{
  ui.default();
  flush();
  run({doc,win,vp,root,style,flush,Input:HTMLInputElement});
 }finally{
  cleanup();
  for(const [key,descriptor] of old){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);
   else delete globalThis[key];
  }
 }
}

test('F3 client: switching inputs while IME remains open restores keyboard marker',()=>{
 simulate(({doc,win,vp,root,flush,Input})=>{
  const first=new Input();doc.activeElement=first;
  win.innerHeight=530;vp.height=530;doc.emit('focusin');vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,'true');
  doc.activeElement=null;doc.emit('focusout');flush();
  // IME remains visually open during the focus gap: never flash the dock.
  assert.equal(root.dataset.mobileKeyboard,'true');
  const second=new Input();doc.activeElement=second;doc.emit('focusin');flush();
  assert.equal(root.dataset.mobileKeyboard,'true');
  assert.equal(root.style===undefined,false);
 });
});

test('F3 client: keyboard visual recovery clears IME marker and updates visible height',()=>{
 simulate(({doc,win,vp,root,style,flush,Input})=>{
  doc.activeElement=new Input();win.innerHeight=520;vp.height=520;
  doc.emit('focusin');flush();assert.equal(root.dataset.mobileKeyboard,'true');
  doc.activeElement=null;win.innerHeight=800;vp.height=800;
  doc.emit('focusout');vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,undefined);
  assert.equal(style.get('--gx-visible-height'),'800px');
 });
});

test('F3 client: pinch zoom does not preserve a false open-IME state',()=>{
 simulate(({doc,win,vp,root,flush,Input})=>{
  doc.activeElement=new Input();win.innerHeight=520;vp.height=520;
  doc.emit('focusin');flush();assert.equal(root.dataset.mobileKeyboard,'true');
  vp.scale=1.4;vp.height=360;vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,undefined);
  vp.scale=1;vp.height=520;vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,'true');
 });
});

test('F3 client: orientation rebaselines without marking idle pages as keyboard',()=>{
 simulate(({doc,win,vp,root,flush})=>{
  win.innerWidth=740;win.innerHeight=410;vp.height=410;
  win.emit('orientationchange');vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,undefined);
 });
});

test('F3 client: an already-open IME scrolls each newly focused hidden field',()=>{
 simulate(({doc,win,vp,root,flush,Input})=>{
  const first=new Input();first.rect={top:10,bottom:650};
  doc.activeElement=first;win.innerHeight=510;vp.height=510;
  doc.emit('focusin');flush();
  assert.equal(first.scrollCalls,1);
  assert.equal(root.dataset.mobileKeyboard,'true');
  const second=new Input();second.rect={top:10,bottom:675};
  doc.activeElement=second;doc.emit('focusin');flush();
  assert.equal(second.scrollCalls,1,'focus transfer should recheck occluded editor');
  assert.equal(root.dataset.mobileKeyboard,'true');
 });
});

test('F3 client: focus blur followed by visible viewport recovery reveals dock',()=>{
 simulate(({doc,win,vp,root,flush,Input})=>{
  doc.activeElement=new Input();win.innerHeight=500;vp.height=500;
  doc.emit('focusin');flush();assert.equal(root.dataset.mobileKeyboard,'true');
  doc.activeElement=null;doc.emit('focusout');flush();
  assert.equal(root.dataset.mobileKeyboard,'true');
  win.innerHeight=800;vp.height=800;vp.emit('resize');flush();
  assert.equal(root.dataset.mobileKeyboard,undefined);
 });
});
