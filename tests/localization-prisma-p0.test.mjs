import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {chapterPackCoverage,literalConstants,runtimeReachable,isUnreleasedNarrative} from '../scripts/localization-coverage.mjs';
import {authoredStringAnalysis,audit} from '../scripts/localization-audit.mjs';
import {translator} from '../lib/localization/shared.ts';
import {messageSection} from '../lib/localization/section.ts';
import {APPROVED_CHAPTER_RUBRICS} from '../lib/detroid/approved-chapter-rubrics.ts';
const read=file=>fs.readFileSync(file,'utf8');
const scenario={id:'case',version:1,nodes:[{id:'start',title:'Tu caso {0}',choices:[{id:'a',label:'Una opción'}]}]};
const source='export const CHAPTER_02='+JSON.stringify(scenario)+';';
function packs(change=()=>{}){
 const items={en:{title:'Your case {0}',choice:'An option'},pt:{title:'Seu caso {0}',choice:'Uma opção'},fr:{title:'Votre cas {0}',choice:'Une option'}};
 return 'const base={scenario:"case",version:1,status:"draft_needs_review"};'+Object.entries(items).map(([locale,text])=>{
  const p={locale,titles:{start:text.title},choices:{'start.a':text.choice}};change(p,locale);
  return 'export const CHAPTER_02_'+locale.toUpperCase()+'={...base,...'+JSON.stringify(p)+'};';
 }).join('');
}
test('keyed narrative coverage validates all locales, identities, source nodes and choices without evaluating code',()=>{
 const complete=chapterPackCoverage(source,packs(),2);assert.deepEqual(complete.issues,[]);assert.equal(complete.sourceCovered.size,2);assert.equal(complete.packCovered.size,6);assert.equal(complete.approval,'pending_human_review');
 for(const mutate of [p=>delete p.titles.start,p=>p.titles.start=' ',p=>p.choices.orphan='Extra',p=>p.titles.start='Your case {1}',p=>p.locale='es',p=>p.version=2])assert.ok(chapterPackCoverage(source,packs((p,l)=>{if(l==='fr')mutate(p);}),2).issues.length);
 assert.ok(chapterPackCoverage(source,packs().replace('export const CHAPTER_02_FR','export const OTHER'),2).issues.length);
 const key='localizationDoNotExecute';globalThis[key]=false;
 assert.equal(literalConstants('const x=(()=>{globalThis.'+key+'=true;return {x:"bad"};})();').has('x'),false);assert.equal(globalThis[key],false);delete globalThis[key];
 const extra=authoredStringAnalysis('pack.ts',packs()+'const unexpected="Etiqueta nueva sin traducción";');assert.ok(extra.strings.includes('Etiqueta nueva sin traducción'));assert.ok(!complete.packCovered.has('Etiqueta nueva sin traducción'));
});
test('all 23 existing draft packs cover their precise scenario IDs and preserve publication approval as pending',()=>{
 for(let chapter=2;chapter<=24;chapter++){
  const n=String(chapter).padStart(2,'0'),r=chapterPackCoverage(read('lib/detroid/scenarios/chapter-'+n+'.ts'),read('lib/detroid/scenarios/translations/chapter-'+n+'.ts'),chapter);
  assert.deepEqual(r.issues,[],n);assert.ok(r.sourceCovered.size>10);assert.equal(r.approval,'pending_human_review');
 }
 assert.equal(APPROVED_CHAPTER_RUBRICS.length,23);
});
test('approved rubric proposals are reachable while isolated proposals retain unreleased classification',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-rubric-reach-'));
 try{
  const file='lib/detroid/chapter-rubrics.ts';fs.mkdirSync(path.join(root,'lib/detroid'),{recursive:true});fs.mkdirSync(path.join(root,'app'));
  fs.writeFileSync(path.join(root,file),'export const proposal="Criterio propuesto";');fs.writeFileSync(path.join(root,'app/page.tsx'),'export default()=>null;');
  let reachable=runtimeReachable(root,['app/page.tsx',file]);assert.equal(isUnreleasedNarrative(file,reachable),true);
  fs.writeFileSync(path.join(root,'app/page.tsx'),'export {proposal} from "../lib/detroid/chapter-rubrics";');reachable=runtimeReachable(root,['app/page.tsx',file]);assert.equal(isUnreleasedNarrative(file,reachable),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
 const files=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(f.includes('/localization/'))continue;if(e.isDirectory())walk(f);else if(/\.tsx?$/.test(f))files.push(f);}}walk('app');walk('lib');
 const reachable=runtimeReachable('.',files);assert.equal(reachable.has('lib/detroid/chapter-rubrics.ts'),true);assert.equal(reachable.has('lib/detroid/approved-chapter-rubrics.ts'),true);
});
test('Prisma and upgrade routes select their section; translated examples keep identifiers and multiline records',()=>{
 for(const route of ['/detroid','/p0/upgrade'])assert.equal(messageSection(route),'prisma');
 for(const group of ['academia','capitulos','conversaciones','experiencia','gestion','laboratorio','misiones','studio','temporadas']){
  assert.equal(messageSection('/detroid/'+group),'prisma-'+group);
  assert.equal(messageSection('/detroid/'+group+'/nested'),'prisma-'+group);
 }
 const spanish='actor-1|Coordinación|Comprobar alcance y capacidad\nactor-2|Operaciones|Verificar resultados y riesgos';
 for(const locale of ['en','pt','fr']){
  const dict=JSON.parse(read('lib/localization/'+locale+'-complete.json')),t=translator(dict);
  assert.notEqual(t('Laboratorio corporativo'),'Laboratorio corporativo');assert.notEqual(t('No pudimos confirmar la operación. Reintentar conserva la misma solicitud.'),'No pudimos confirmar la operación. Reintentar conserva la misma solicitud.');
  const example=t(spanish).split('\n');assert.equal(example.length,2);assert.equal(example[0].split('|')[0],'actor-1');assert.equal(example[1].split('|')[0],'actor-2');
  assert.ok(!JSON.stringify(dict).includes('Aster Fabricación'));
  assert.match(read('scripts/localization-sections.mjs'),/prisma:\['app\/detroid\/page\.tsx','app\/p0'\]/);
 }
});

test('an unknown chapter version cannot fall back to the first chapter academic RPC',async()=>{
 const {loadTs}=await import('./helpers/load-typescript.mjs');
 const {supabaseAcademicEvidence}=loadTs('lib/detroid/supabase-academic-evidence.ts');let calls=0;
 const write=supabaseAcademicEvidence({rpc:async()=>{calls++;throw Error('must not call');}});
 await assert.rejects(write({id:'owner',active:true},{id:'a',ownerId:'owner',organizationId:null,scenarioId:'detroid-ch02-discovery',scenarioVersion:999,revision:3},{requestId:'11111111-1111-4111-8111-111111111111',draft:'Una explicación auténtica que distingue hechos, alternativas, límites, riesgos y una siguiente comprobación verificable sin inventar resultados ni compromisos.',assistance:'independent'}),/DETROID_ACTIVITY_UNAVAILABLE/);assert.equal(calls,0);
});

test('actual management and Starter markup uses locale dictionaries while private names and form identifiers remain unchanged',async()=>{
 const {createRequire}=await import('node:module'),require=createRequire(import.meta.url),ts=(await import('typescript')).default,React=await import('react');
 const {renderToStaticMarkup}=await import('react-dom/server');const {loadTs}=await import('./helpers/load-typescript.mjs');
 const treeCode=ts.transpileModule(read('lib/localization/tree.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,tree={exports:{}};new Function('require','module','exports',treeCode)(require,tree,tree.exports);
 for(const locale of ['en','pt','fr']){
  const dict=JSON.parse(read('lib/localization/'+locale+'-complete.json')),t=translator(dict);
  function component(file){
   const code=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText,module={exports:{}};
   new Function('require','module','exports',code)(name=>{
    if(/localization\/(client|server)$/.test(name))return {__esModule:true,default:({children})=>tree.exports.translateTree(children,t)};
    if(name.endsWith('localization/provider'))return {useLanguage:()=>({locale,t})};
    if(name==='next/link')return {__esModule:true,default:({children,prefetch,...props})=>React.createElement('a',props,children)};
    if(name.endsWith('.module.css'))return {__esModule:true,default:{}};
    return require(name);
   },module,module.exports);return module.exports.default;
  }
  const Manager=component('app/components/detroid/management-workbench.tsx');
  const html=renderToStaticMarkup(React.createElement(Manager,{organizations:[{id:'11111111-1111-4111-8111-111111111111',name:'Organización'}],initial:{}}));
  assert.ok(html.includes(t('Laboratorio corporativo')));assert.ok(html.includes(t('Consultar estado')));assert.doesNotMatch(html,/>Laboratorio corporativo</);
  assert.match(html,/translate="no"[^>]*value="11111111-1111-4111-8111-111111111111"[^>]*>Organización<|value="11111111-1111-4111-8111-111111111111"[^>]*>Organización</);
  assert.match(html,/name="challenges"/);assert.match(html,/name="resources"/);assert.ok(!html.includes('Aster Fabricación'));
  const Starter=component('app/components/p0/prisma-starter-dashboard.tsx');
  const dashboard=renderToStaticMarkup(React.createElement(Starter,{locale,unlockedChapterId:'account-in-risk',hiddenChapterCount:1,chapterHref:'/detroid',evidence:{chapterId:'account-in-risk',chapterTitle:'Cuenta en riesgo',chapterSummary:'Investiga, decide y revisa las consecuencias de un compromiso profesional.',completedStages:1,totalStages:3,reviewedDecisions:0,evidenceEntries:0,strengths:[],updatedAt:null}}));
  assert.ok(dashboard.includes(t('Decide. Aprende. Evoluciona.')));assert.ok(dashboard.includes(t('Continuar mi capítulo')));assert.match(dashboard,/href="\/detroid"/);assert.doesNotMatch(dashboard,/>Decide\. Aprende\. Evoluciona\.</);
 }
});
