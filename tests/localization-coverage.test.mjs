import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {authoredStringAnalysis,authoredStrings} from '../scripts/localization-audit.mjs';
import {runtimeReachable,isUnreleasedNarrative,firstChapterCoverage} from '../scripts/localization-coverage.mjs';

const copy=langs=>'const copy='+JSON.stringify(langs)+' as const;';
test('complete nested inline locales cover only their own labels',()=>{
 const result=authoredStringAnalysis('component.tsx',copy({es:{title:'Tu caso',items:['Uno']},en:{title:'Your case',items:['One']},pt:{title:'Seu caso',items:['Um']},fr:{title:'Votre cas',items:['Un']}})+'const page=<p>Texto fuera del diccionario</p>;');
 assert.deepEqual(result.inlineProblems,[]);
 assert.deepEqual(result.strings,['Texto fuera del diccionario']);
});
test('missing languages, missing keys, empty values and changed placeholders fail coverage',()=>{
 const cases=[
  {es:{x:'Tu caso'},en:{x:'Case'},pt:{x:'Caso'}},
  {es:{x:'Tu caso'},en:{x:'Case'},pt:{x:'Caso'},fr:{other:'Cas'}},
  {es:{x:'Tu caso'},en:{x:'Case'},pt:{x:'Caso'},fr:{x:' '}},
  {es:{x:'Tu caso {0}'},en:{x:'Case {0}'},pt:{x:'Caso {0}'},fr:{x:'Cas {1}'}}
 ];
 for(const item of cases)assert.ok(authoredStringAnalysis('component.tsx',copy(item)).inlineProblems.length);
});
test('referenced locale objects are not silently exempted',()=>{
 const r=authoredStringAnalysis('component.ts','const es={title:"tu caso"}; const c={es,en:external,pt:external,fr:external};');
 assert.ok(r.strings.includes('tu caso'));
});
test('TypeScript generics and type documentation never turn into JSX labels',()=>{
 const source='const clone=<T>(value:T):T=>structuredClone(value); type Contract="label as señal candidata"; const label="tu progreso";';
 assert.deepEqual(authoredStrings('model.ts',source),['tu progreso']);
});
async function withGraph(files,run){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-locale-graph-'));
 try{for(const [file,source]of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),source);}await run(runtimeReachable(root,Object.keys(files)));}
 finally{fs.rmSync(root,{recursive:true,force:true});}
}
const chapter='lib/detroid/scenarios/chapter-02.ts';
test('unreferenced editorial chapters remain reported as unreleased',()=>withGraph({'app/page.tsx':'export default()=>null;',[chapter]:'export const text="Caso no publicado";'},reachable=>{
 assert.equal(isUnreleasedNarrative(chapter,reachable),true);
 assert.equal(isUnreleasedNarrative('lib/new-module.ts',reachable),false);
}));
test('transitive runtime reexports activate a draft in the translation gate',()=>withGraph({'app/page.tsx':'import {text} from "../lib/barrel";','lib/barrel.ts':'export {text} from "./detroid/scenarios/chapter-02";',[chapter]:'export const text="Caso no publicado";'},reachable=>{
 assert.equal(isUnreleasedNarrative(chapter,reachable),false);
}));
test('type-only imports do not activate narratives',()=>withGraph({'app/page.tsx':'import type {Text} from "../lib/detroid/scenarios/chapter-02";',[chapter]:'export type Text=string;'},reachable=>{
 assert.equal(isUnreleasedNarrative(chapter,reachable),true);
}));
test('literal and bounded computed imports activate matching chapters',async()=>{
 for(const expression of ['import("../lib/detroid/scenarios/chapter-02")','import(`../lib/detroid/scenarios/${number}.ts`)','import(modulePath)']){
  await withGraph({'app/page.tsx':expression,[chapter]:'export const text="Caso";'},reachable=>assert.equal(isUnreleasedNarrative(chapter,reachable),false));
 }
});
test('server-only narrative coverage checks every real node and choice without exporting a client catalog',()=>{
 const campaign=fs.readFileSync('lib/detroid/campaign.ts','utf8'),presenter=fs.readFileSync('lib/detroid/presentation-server.ts','utf8');
 const result=firstChapterCoverage(campaign,presenter);
 assert.deepEqual(result.issues,[]);assert.equal(result.covered.size,17);
 const incomplete=presenter.replace("'request.investigate':","'request.changed':");
 assert.ok(firstChapterCoverage(campaign,incomplete).issues.length);
});
