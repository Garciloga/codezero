import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DETROID_STAGES} from '../lib/detroid/campaign.ts';
import {DETROID_PUBLIC_CHAPTER_CATALOG} from '../lib/detroid/scenarios/public-catalog.ts';
import {DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';

const read=(relative)=>readFileSync(new URL(relative,import.meta.url),'utf8');
const forbidden=['scenarioId','scenarioVersion','initial','metrics','nodes','choices','delta','later','pending','events','editorial','humanReview','competencyLevel','certificate'];

test('public catalog has 24 ordered stage chapter cards with real title and stage',()=>{
 assert.equal(DETROID_PUBLIC_CHAPTER_CATALOG.length,24);
 assert.equal(DETROID_STAGES.length,8);
 assert.deepEqual(DETROID_PUBLIC_CHAPTER_CATALOG.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 for(const [i,chapter] of DETROID_PUBLIC_CHAPTER_CATALOG.entries()){
  const stage=DETROID_STAGES[Math.floor(i/3)];
  assert.equal(chapter.stageId,stage.id);
  assert.equal(chapter.stageTitle,stage.title);
  assert.equal(chapter.title,stage.chapters[i%3]);
  assert.equal(chapter.locale,'es');
 }
});

test('only original chapter 1 is sandbox; authored future chapters are not released',()=>{
 assert.equal(DETROID_PUBLIC_CHAPTER_CATALOG[0].availability,'sandbox');
 for(const c of DETROID_PUBLIC_CHAPTER_CATALOG.slice(1))assert.equal(c.availability,'unreleased');
 assert.deepEqual(DETROID_PUBLIC_CHAPTER_CATALOG.map(c=>c.availability),DETROID_CHAPTER_INVENTORY.map(c=>c.state==='active_sandbox'?'sandbox':'unreleased'));
});

test('public catalog exposes no unpublished scenario IDs, commands, metrics or editorial keys',()=>{
 for(const card of DETROID_PUBLIC_CHAPTER_CATALOG){
  assert.deepEqual(Object.keys(card).sort(),['availability','chapterNumber','locale','stageId','stageTitle','title'].sort());
  for(const key of forbidden)assert.ok(!Object.hasOwn(card,key),'unexpected private/public field: '+key);
  assert.ok(!JSON.stringify(card).includes('detroid-ch'));
 }
});

test('public-catalog source cannot import the full authoring or editor-only registry',()=>{
 const src=read('../lib/detroid/scenarios/public-catalog.ts');
 assert.doesNotMatch(src,/^\s*import\s/gm,'safe public catalog must have zero runtime or type imports');
 assert.doesNotMatch(src,/\bCHAPTER_\d\d\b|DETROID_AUTHORED_SCENARIOS|DETROID_BATCH_\d\d_SCENARIOS/);
 assert.match(src,/const STAGE_OUTLINE = \[/,'outline must be self-contained');
});

test('client outline is independent of candidate scenario and editorial payloads',()=>{
 const src=read('../lib/detroid/scenarios/public-catalog.ts');
 assert.doesNotMatch(src,/\.\.\/scenarios\/|\.\/chapter-|\.\/editorial-|\bScenario\b|\bChapterEditorial\b/);
 const json=JSON.stringify(DETROID_PUBLIC_CHAPTER_CATALOG);
 for(const sensitive of ['incident','premature','setback','audit','initial','terminalNotes','delta','humanReview']){
  assert.ok(!json.includes('"'+sensitive+'"'));
 }
});

test('public catalog and each chapter card are frozen against accidental runtime release',()=>{
 assert.equal(Object.isFrozen(DETROID_PUBLIC_CHAPTER_CATALOG),true);
 for(const card of DETROID_PUBLIC_CHAPTER_CATALOG)assert.equal(Object.isFrozen(card),true);
 assert.throws(()=>{DETROID_PUBLIC_CHAPTER_CATALOG[1].availability='sandbox';},TypeError);
 assert.throws(()=>{DETROID_PUBLIC_CHAPTER_CATALOG.push({chapterNumber:25});},TypeError);
 assert.equal(DETROID_PUBLIC_CHAPTER_CATALOG.length,24);
 assert.equal(DETROID_PUBLIC_CHAPTER_CATALOG[1].availability,'unreleased');
});
