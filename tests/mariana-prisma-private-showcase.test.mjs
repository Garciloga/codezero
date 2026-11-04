import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {marianaShowcaseData} from '../lib/detroid/mariana-showcase.ts';

const root=resolve(import.meta.dirname,'..');

test('Mariana private showcase derives all 24 chapters from actual replayed scenarios',()=>{
 const data=marianaShowcaseData();
 assert.equal(data.total,24);
 assert.equal(data.completed,19);
 assert.equal(data.chapters.filter(c=>c.status==='in_progress').length,1);
 assert.equal(data.chapters.filter(c=>c.status==='pending').length,4);
 assert.equal(data.totalDecisions,data.chapters.filter(c=>c.status==='completed')
  .reduce((n,c)=>n+c.events.length,0));
 assert.equal(data.totalDeferred,data.chapters.filter(c=>c.status==='completed')
  .reduce((n,c)=>n+c.events.reduce((m,e)=>m+e.deferred,0),0));
 for(const chapter of data.chapters) {
  const ids=new Set(chapter.nodes.map(n=>n.id));
  assert.ok(ids.has(chapter.start));
  for(const node of chapter.nodes) {
   for(const choice of node.choices) {
    assert.ok(ids.has(choice.next),'edges must end inside their scenario');
    for(const at of choice.deferred)assert.ok(ids.has(at),'deferred effects link to actual scene');
   }
  }
  for(const event of chapter.events) {
   const node=chapter.nodes.find(n=>n.id===event.node);
   assert.ok(node?.choices.some(c=>c.id===event.choice),'chosen edges come from engine replay');
  }
 }
});

test('practice heatmap measures replayed activity, never invented aptitude scores',()=>{
 const data=marianaShowcaseData();
 assert.equal(data.periods.length,7);
 assert.equal(data.heatRows.length,8);
 assert.ok(data.heatRows.every(r=>r.values.length===7));
 assert.equal(data.heatRows.flatMap(r=>r.values).reduce((a,b)=>a+b,0),data.totalDecisions);
 assert.equal(data.chapters.filter(c=>c.status==='pending').every(c=>c.decisions===0),true);
});

test('private Mariana role perspectives are not added to real team routes or APIs',()=>{
 const page=readFileSync(resolve(root,'app/demo-prisma/page.tsx'),'utf8');
 const client=readFileSync(resolve(root,'app/demo-prisma/mariana-views.tsx'),'utf8');
 assert.match(page,/showcaseVisible&&<MarianaViews data=\{marianaShowcaseData\(\)\}/);
 assert.match(page,/await requireOwner\(session\.user\.id\)/);
 assert.match(client,/Vista Team Leader/);
 assert.match(client,/Vista empresarial/);
 assert.match(client,/Mapa de calor/);
 assert.match(client,/TreeDiagram/);
 assert.match(client,/datos|sintéticos|sintéticas/i);
 assert.doesNotMatch(client,/supabase|fetch\(|\.insert\(|\.upsert\(/);
});
