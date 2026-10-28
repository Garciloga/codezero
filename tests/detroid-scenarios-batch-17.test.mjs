import test from 'node:test';
import assert from 'node:assert/strict';
import {DETROID_AUTHORED_SCENARIOS} from '../lib/detroid/scenarios/index.ts';
import {DETROID_DRAFT_TRANSLATIONS} from '../lib/detroid/scenarios/translations/index.ts';
import {translationGaps} from '../lib/detroid/scenarios/translations/types.ts';

const byId=new Map(DETROID_AUTHORED_SCENARIOS.map(s=>[s.id,s]));

test('every registered pack targets an authored candidate chapter, once per locale',()=>{
  const keys=DETROID_DRAFT_TRANSLATIONS.map(p=>`${p.scenario}:${p.locale}`);
  assert.equal(new Set(keys).size,keys.length);
  for(const p of DETROID_DRAFT_TRANSLATIONS){
    assert.ok(byId.has(p.scenario),p.scenario);
    assert.notEqual(p.scenario,'account-in-risk','chapter 1 is translated by presentation-server');
  }
  for(const id of new Set(DETROID_DRAFT_TRANSLATIONS.map(p=>p.scenario)))
    assert.deepEqual(DETROID_DRAFT_TRANSLATIONS.filter(p=>p.scenario===id).map(p=>p.locale).sort(),['en','fr','pt'],id);
});

for(const p of DETROID_DRAFT_TRANSLATIONS){
  const s=byId.get(p.scenario);
  test(`${p.scenario} ${p.locale}: exact coverage, draft status, no Spanish leftovers`,()=>{
    assert.equal(p.status,'draft_needs_review');
    assert.deepEqual(translationGaps(s,p),{missing:[],orphan:[],versionMismatch:false});
    const es=new Set([...s.nodes.map(n=>n.title),...s.nodes.flatMap(n=>n.choices.map(c=>c.label))]);
    for(const v of [...Object.values(p.titles),...Object.values(p.choices)])assert.ok(!es.has(v),v);
    assert.match(p.titles[s.start],/fictional|fictíci|ficti[fv]/,'fictional disclaimer');
  });
}

test('all 23 candidate chapters have draft packs in en, pt and fr',()=>{
  const covered=new Set(DETROID_DRAFT_TRANSLATIONS.map(p=>p.scenario));
  for(const s of DETROID_AUTHORED_SCENARIOS.slice(1))assert.ok(covered.has(s.id),s.id);
  assert.equal(DETROID_DRAFT_TRANSLATIONS.length,23*3);
});
