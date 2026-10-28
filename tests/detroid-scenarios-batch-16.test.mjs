import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHAPTER_02} from '../lib/detroid/scenarios/chapter-02.ts';
import {CHAPTER_02_TRANSLATIONS} from '../lib/detroid/scenarios/translations/chapter-02.ts';
import {translationGaps} from '../lib/detroid/scenarios/translations/types.ts';

test('chapter 02 has exactly one draft pack per pending locale',()=>{
  assert.deepEqual(CHAPTER_02_TRANSLATIONS.map(p=>p.locale).sort(),['en','fr','pt']);
  for(const p of CHAPTER_02_TRANSLATIONS)assert.equal(p.status,'draft_needs_review');
});

for(const pack of CHAPTER_02_TRANSLATIONS){
  test(`chapter 02 ${pack.locale}: covers every node and choice, no orphans, same version`,()=>{
    assert.deepEqual(translationGaps(CHAPTER_02,pack),{missing:[],orphan:[],versionMismatch:false});
  });
  test(`chapter 02 ${pack.locale}: no untranslated Spanish text left behind`,()=>{
    const es=new Set([...CHAPTER_02.nodes.map(n=>n.title),...CHAPTER_02.nodes.flatMap(n=>n.choices.map(c=>c.label))]);
    for(const v of [...Object.values(pack.titles),...Object.values(pack.choices)])assert.ok(!es.has(v),v);
  });
  test(`chapter 02 ${pack.locale}: fictional-company disclaimer preserved`,()=>{
    assert.match(pack.titles.handoff,/fictional|fictícia|fictive/);
  });
}

test('translationGaps reports missing, orphan and version drift',()=>{
  const [en]=CHAPTER_02_TRANSLATIONS;
  const {proposal:_p,...titles}=en.titles;
  const broken={...en,version:2,titles:{...titles,ghost:'x'}};
  assert.deepEqual(translationGaps(CHAPTER_02,broken),{missing:['proposal'],orphan:['ghost'],versionMismatch:true});
});

test('translation packs are not wired into runtime, API or client code',()=>{
  for(const f of ['lib/detroid/scenarios/index.ts','lib/detroid/server.ts','lib/detroid/presentation-server.ts','lib/detroid/client.ts'])
    assert.doesNotMatch(readFileSync(f,'utf8'),/scenarios\/translations/);
});
