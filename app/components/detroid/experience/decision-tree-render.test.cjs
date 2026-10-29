'use strict';
// ReactDOMServer integration smoke. Run after npm ci:
// node --test app/components/detroid/experience/decision-tree-render.test.cjs
// This harness transpiles only local read-only TSX at test time. It never fetches
// data or loads the server authorization boundary; the Journey is a fixture.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

const loaded = new Map();
const css = new Proxy({}, {get:(_target,key)=>typeof key==='string'?key:undefined});

function readLocal(from,request) {
 const resolved = path.resolve(path.dirname(from),request);
 for(const filename of [resolved,resolved+'.tsx',resolved+'.ts',resolved+'.jsx',resolved+'.js']){
  if(fs.existsSync(filename)&&fs.statSync(filename).isFile())return filename;
 }
 throw new Error('Missing scoped Prisma module '+request);
}

function load(file) {
 const filename = path.resolve(__dirname,file);
 if(loaded.has(filename))return loaded.get(filename).exports;
 const source = fs.readFileSync(filename,'utf8');
 const compiled=ts.transpileModule(source,{fileName:filename,compilerOptions:{
  module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
  target:ts.ScriptTarget.ES2022,esModuleInterop:true,
 },reportDiagnostics:true});
 const errors=(compiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
 assert.deepEqual(errors.map(e=>ts.flattenDiagnosticMessageText(e.messageText,' ')),[]);
 const mod=new Module(filename,module);
 mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
 loaded.set(filename,mod);
 mod.require=(request)=>{
  if(request.endsWith('.module.css'))return {__esModule:true,default:css};
  if(request==='next/link')return {__esModule:true,default:({children,href})=>React.createElement('a',{href},children)};
  if(request.startsWith('.'))return load(readLocal(filename,request));
  return require(request);
 };
 mod._compile(compiled.outputText,filename);
 return mod.exports;
}

const Tree=load('./decision-tree.tsx').default;
const Inspector=load('./decision-inspector.tsx').default;
const Stages=load('./decision-stages.tsx').default;
const {projectTreeWindow}=load('./tree-projection.ts');

function journey(){
 const choices=Array.from({length:16},(_,n)=>({
  id:'option_'+n,label:'Visible choice '+n,
  next:'SECRET_FUTURE_ROUTE_'+n,delta:{risk:9000},
 }));
 return {id:'recorded_attempt',scenario:'authorized_fixture',version:1,revision:3,
  finished:false,current:'current_node',company:'Case Co',
  nodes:[
   {id:'first',title:'First known step',status:'visited',
    decision:{sequence:1,choice:'choice_1',label:'Recorded decision one',reason:'Known reason one',
     confidence:30,assistance:'independent',before:{risk:3,capacity:4},
     after:{risk:2,capacity:6},effects:[]}},
   {id:'second',title:'Second known step',status:'visited',
    decision:{sequence:2,choice:'choice_2',label:'Recorded decision two',reason:'Known reason two',
     confidence:45,assistance:'guided',before:{risk:2},after:{risk:5},
     effects:[{key:'observed_defer',causeSequence:1,observedSequence:2,delta:{risk:3}}]}},
   {id:'current_node',title:'Current authorized step',status:'current',decision:null}
  ],
  edges:[{sequence:1,from:'first',to:'second'},{sequence:2,from:'second',to:'current_node'}],
  choices,
 };
}

const render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,props));

test('SSR renders bounded known choices, never their future transitions',()=>{
 const html=render(Tree,{journey:journey(),locale:'en'});
 for(let n=0;n<6;n++)assert.match(html,new RegExp('Visible choice '+n+'(?=[^0-9]|$)'));
 for(let n=6;n<16;n++)assert.doesNotMatch(html,new RegExp('Visible choice '+n+'(?=[^0-9]|$)'));
 assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE|9000/);
 assert.match(html,/Visible options/);
 assert.match(html,/1–6/);
 assert.match(html,/Current authorized step/);
});

test('SSR empty state has no inspector, choices or observed metrics',()=>{
 const html=render(Tree,{journey:null,locale:'es'});
 assert.match(html,/No hay nodos autorizados/);
 assert.doesNotMatch(html,/Visible choice|SECRET_FUTURE_ROUTE|Riesgo narrativo acumulado/);
});

test('SSR historical or finished route does not reveal current alternatives',()=>{
 const fixture=journey();fixture.finished=true;fixture.nodes[2].status='completed';
 const html=render(Tree,{journey:fixture,locale:'en'});
 assert.match(html,/Recorded decision one/);
 assert.doesNotMatch(html,/Visible choice|SECRET_FUTURE_ROUTE/);
});

test('SSR of historical inspector shows observed metrics, risk and no made-up skills',()=>{
 const html=render(Inspector,{journey:journey(),selected:0,locale:'en',id:'details',onCause:()=>{}});
 assert.match(html,/Recorded decision one/);
 assert.match(html,/Narrative risk balance decreased/);
 assert.match(html,/before/i);
 assert.match(html,/<table>/);
 assert.match(html,/role="listitem"/);
 assert.match(html,/does not link competencies/i);
 assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE/);
});

test('SSR of selected later step includes only recorded causal effects',()=>{
 const html=render(Inspector,{journey:journey(),selected:1,locale:'es',id:'details',onCause:()=>{}});
 assert.match(html,/Causada por la decisión/);
 assert.match(html,/Observada en la decisión/);
 assert.match(html,/El saldo narrativo de riesgo aumentó/);
 assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE/);
});

test('SSR stage rail works from the same authorized window without future labels',()=>{
 const fixture=journey();
 const html=render(Stages,{window:projectTreeWindow(fixture,2),selected:2,
  locale:'es',detailId:'details',onSelect:()=>{},onKey:()=>{},
  buttonRefs:{current:new Map()}});
 assert.match(html,/Current authorized step/);
 assert.match(html,/aria-current="step"/);
 assert.doesNotMatch(html,/Visible choice|SECRET_FUTURE_ROUTE/);
});

test('SSR accessible history links to the observed-effects disclosure',()=>{
 const html=render(Tree,{journey:journey(),locale:'es'});
 const summary=html.match(/<summary id="([^"]+)">Consecuencias diferidas observadas/);
 assert.ok(summary,'Observed effects must have a focusable summary ID');
 assert.ok(html.includes('aria-controls="'+summary[1]+'"'),
  'History action must point to the exact effects disclosure');
});

test('SSR inspector bounds recorded effects to four per page',()=>{
 const fixture=journey();
 fixture.nodes[1].decision.effects=Array.from({length:9},(_,n)=>({
  key:'observed-effect-'+n,causeSequence:1,observedSequence:2,delta:{risk:n+1}
 }));
 const html=render(Inspector,{journey:fixture,selected:1,locale:'en',id:'details',onCause:()=>{}});
 assert.match(html,/Visible effects/);
 assert.match(html,/1–4/);
 assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE/);
});

test('SSR inspector draws only the first twelve simulated metric snapshots',()=>{
 const fixture=journey();
 const before={risk:3},after={risk:2};
 for(let n=0;n<24;n++){before['metric_'+n]=n;after['metric_'+n]=n+1;}
 fixture.nodes[0].decision.before=before;fixture.nodes[0].decision.after=after;
 const html=render(Inspector,{journey:fixture,selected:0,locale:'en',id:'details',onCause:()=>{}});
 assert.match(html,/Visible indicators/);
 assert.match(html,/1–12/);
 assert.match(html,/metric_0/);
 assert.doesNotMatch(html,/metric_20/);
 assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE/);
});

test('SSR inspector respects tree choice visibility and hides known labels',()=>{
 const html=render(Inspector,{journey:journey(),selected:2,locale:'en',id:'details',
  showChoices:false,onCause:()=>{}});
 assert.match(html,/Known options are hidden in this view/);
 assert.doesNotMatch(html,/Visible choice [0-9]|SECRET_FUTURE_ROUTE|9000/);
});

test('SSR canvas legend only describes rendered causes and current choices',()=>{
 const known=render(Tree,{journey:journey(),locale:'en'});
 assert.match(known,/class="choiceKey"/);
 assert.match(known,/class="causalKey"/);
 const noCause=journey();
 noCause.nodes[1].decision.effects=[];
 const noCauseHtml=render(Tree,{journey:noCause,locale:'en'});
 assert.doesNotMatch(noCauseHtml,/class="causalKey"/);
 assert.match(noCauseHtml,/class="choiceKey"/);
 const noChoices=journey();noChoices.choices=[];
 const noChoicesHtml=render(Tree,{journey:noChoices,locale:'en'});
 assert.doesNotMatch(noChoicesHtml,/class="choiceKey"/);
});

test('SSR renders supported locales with localized headings and no future leakage',()=>{
 for(const locale of ['es','en','pt','fr']){
  const html=render(Tree,{journey:journey(),locale});
  assert.match(html,new RegExp('lang="'+locale+'"'));
  assert.doesNotMatch(html,/SECRET_FUTURE_ROUTE/);
 }
});
