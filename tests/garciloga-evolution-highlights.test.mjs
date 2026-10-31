import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evolutionHighlights} from '../lib/evolution/monthly-highlights.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const month1='2026-09',month2='2026-10';
const checkpoints=['2026-09-30T23:59:59.999Z','2026-10-31T11:00:00.000Z'];
const data={
 visibility:'owner_private',kind:'competency_level_evolution',checkpoints,
 series:[
  {key:'communication',points:[{level:1,evidenceCount:4},{level:2,evidenceCount:5}]},
  {key:'planning',points:[{level:0,evidenceCount:1},{level:2,evidenceCount:3}]},
  {key:'technical',points:[{level:0,evidenceCount:0},{level:0,evidenceCount:2}]},
  {key:'negotiation',points:[{level:3,evidenceCount:4},{level:3,evidenceCount:4}]}
 ]
};
const monthly={visibility:'owner_private',months:[{month:month1,evidenceCount:8},{month:month2,evidenceCount:3}]};
const profile={expected:{communication:3,planning:3,technical:3,negotiation:2},weights:{communication:'high',planning:'medium',technical:'low',negotiation:'high'}};
test('monthly chart counts only competencies with reviewed evidence threshold and non-zero levels',()=>{
 const h=evolutionHighlights(data,monthly,profile);
 assert.deepEqual(h.months.map(m=>m.measured),[2,3]);
 assert.equal(h.currentMeasured,3);
 assert.deepEqual(h.latest.newlyMeasured,['planning']);
 assert.deepEqual(h.latest.improved,['communication']);
 assert.equal(h.months[1].newlyMeasured,1);assert.equal(h.months[1].levelIncreases,1);
 assert.equal(h.months[1].registered,3);
});
test('focus is based on measured deficits; zero evidence is not a professional weakness',()=>{
 const h=evolutionHighlights(data,monthly,profile);
 assert.deepEqual(h.focus.map(s=>s.key),['communication','planning']);
 assert.ok(!h.focus.some(s=>s.key==='technical'));
 assert.deepEqual(evolutionHighlights(data,monthly,null).focus,[]);
});
test('month alignment, private origin and absent data fail closed',()=>{
 assert.throws(()=>evolutionHighlights({...data,visibility:'public'},monthly,profile),/INVALID_EVOLUTION_HIGHLIGHTS/);
 assert.throws(()=>evolutionHighlights(data,{...monthly,months:[{month:month2,evidenceCount:1},{month:month1,evidenceCount:1}]},profile),/INVALID_EVOLUTION_HIGHLIGHTS/);
 assert.throws(()=>evolutionHighlights(data,{...monthly,months:[]},profile),/INVALID_EVOLUTION_HIGHLIGHTS/);
});
test('the existing owner-only page and guarded sharing are reused, without new data readers or new permits',()=>{
 const page=read('app/mi-evolucion/page.tsx'),home=read('app/inicio/orbit-home.tsx');
 assert.match(page,/readTrainingPerson\(session,account\.user\.id,org,now\)/);
 assert.match(page,/competencyEvolution\(/);
 assert.match(page,/evolutionHighlights\(evolution,view,person\.profile\)/);
 assert.match(page,/ShareToken/);assert.match(page,/evolutionShareEnabled\(\)/);
 assert.match(home,/evolutionMonthlyEnabled\(\)/);
 assert.match(home,/\/mi-evolucion/);
 assert.doesNotMatch(page,/createAdminSupabase|service_role|\.insert\(|\.update\(/);
});
