import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateScenario} from '../lib/detroid/engine.ts';
import {DETROID_AUTHORED_SCENARIOS,DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';
import {
 DETROID_BATCH_01_EDITORIAL,DETROID_BATCH_02_EDITORIAL,DETROID_BATCH_03_EDITORIAL,
 DETROID_BATCH_04_EDITORIAL,DETROID_BATCH_05_EDITORIAL,DETROID_BATCH_06_EDITORIAL,
 DETROID_BATCH_07_EDITORIAL,DETROID_BATCH_08_EDITORIAL
} from '../lib/detroid/scenarios/editorial.ts';

const source=relative=>readFileSync(new URL(relative,import.meta.url),'utf8');
const pad=n=>String(n).padStart(2,'0');
const editorials=[
 ...DETROID_BATCH_01_EDITORIAL,...DETROID_BATCH_02_EDITORIAL,
 ...DETROID_BATCH_03_EDITORIAL,...DETROID_BATCH_04_EDITORIAL,
 ...DETROID_BATCH_05_EDITORIAL,...DETROID_BATCH_06_EDITORIAL,
 ...DETROID_BATCH_07_EDITORIAL,...DETROID_BATCH_08_EDITORIAL
];

test('24 authored scenarios include sandbox and every numbered chapter exactly once',()=>{
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(s=>s.id)).size,24);
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.scenarioId),DETROID_AUTHORED_SCENARIOS.map(s=>s.id));
});

test('all 23 runtime chapter modules exclude editorial types, exports and private review keys',()=>{
 for(let chapter=2;chapter<=24;chapter++){
  const n=pad(chapter),src=source('../lib/detroid/scenarios/chapter-'+n+'.ts');
  assert.match(src,new RegExp('export const CHAPTER_'+n+': Scenario\\s*='));
  assert.doesNotMatch(src,/ChapterEditorial|_EDITORIAL|editorial-chapters|humanReview|terminalNotes|decisionNotes/);
  assert.doesNotMatch(src,/import\s+.+(?:editorial|types\.ts)/i,'runtime module imports editor data');
 }
});

test('each private dossier contains only its editorial export and remains out of the public registry',()=>{
 const publicRegistry=source('../lib/detroid/scenarios/index.ts');
 const privateRegistry=source('../lib/detroid/scenarios/editorial.ts');
 assert.doesNotMatch(publicRegistry,/editorial-chapters|EDITORIAL|ChapterEditorial|humanReview/);
 assert.doesNotMatch(privateRegistry,/from '\.\/chapter-\d\d\.ts'/);
 for(let chapter=2;chapter<=24;chapter++){
  const n=pad(chapter),privateSource=source('../lib/detroid/scenarios/editorial-chapters/chapter-'+n+'.ts');
  assert.match(privateSource,new RegExp('export const CHAPTER_'+n+'_EDITORIAL: ChapterEditorial\\s*='));
  assert.match(privateSource,/import type \{ChapterEditorial\} from '\.\.\/types\.ts'/);
  assert.doesNotMatch(privateSource,new RegExp('export const CHAPTER_'+n+': Scenario'));
  assert.ok(privateRegistry.includes("from './editorial-chapters/chapter-"+n+".ts'"));
 }
});

test('full editor-only dossiers keep original chapter order, identities, reviews and missing locales',()=>{
 assert.equal(editorials.length,23);
 for(let i=0;i<editorials.length;i++){
  const ed=editorials[i],chapter=i+2;
  assert.equal(ed.chapterNumber,chapter);
  assert.equal(ed.locale,'es');
  assert.deepEqual(ed.missingLocales,['en','pt','fr']);
  assert.ok(ed.company.fictional);
  assert.ok(ed.actors.length>=4);
  assert.ok(ed.humanReview.questions.length>=4);
  const scene=DETROID_AUTHORED_SCENARIOS[i+1];
  assert.equal(ed.decisionNotes.length,scene.nodes.filter(n=>!n.terminal).length);
  assert.equal(ed.terminalNotes.length,scene.nodes.filter(n=>n.terminal).length);
 }
});

test('authoring metadata isolation does not mutate any Scenario identity or version',()=>{
 for(const [i,s] of DETROID_AUTHORED_SCENARIOS.entries()){
  assert.doesNotThrow(()=>validateScenario(s),'invalid scenario at catalog position '+i);
  assert.equal(s.version,1);
  assert.equal(DETROID_CHAPTER_INVENTORY[i].scenarioId,s.id);
  assert.ok(!Object.hasOwn(s,'actors'));
  assert.ok(!Object.hasOwn(s,'humanReview'));
  assert.ok(!Object.hasOwn(s,'editorial'));
  assert.ok(!Object.hasOwn(s,'competencyLevel'));
  assert.ok(!Object.hasOwn(s,'certification'));
 }
});

test('no candidate module imports another candidate, avoiding accidental cross-chapter access',()=>{
 for(let chapter=2;chapter<=24;chapter++){
  const src=source('../lib/detroid/scenarios/chapter-'+pad(chapter)+'.ts');
  assert.doesNotMatch(src,/from '\.\/chapter-\d\d\.ts'/);
  assert.match(src,/import type \{Scenario\} from '\.\.\/engine\.ts'/);
 }
});

test('the original sandbox remains distinct and unpublished candidates are all present',()=>{
 const root=DETROID_AUTHORED_SCENARIOS[0];
 assert.equal(root.id,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY[0].state,'active_sandbox');
 for(const entry of DETROID_CHAPTER_INVENTORY.slice(1)){
  assert.equal(entry.state,'candidate_unwired');
  assert.ok(entry.scenarioId);
  assert.equal(entry.scenarioVersion,1);
 }
});
