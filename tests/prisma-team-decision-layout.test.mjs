import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticPlannedMonthsMap} from '../lib/detroid/team-decision-map.ts';
import {teamDecisionLayout,windowTeamDecisionMap} from '../app/components/prisma-team-decision-map/team-decision-layout.ts';

test('twelve authored months fill twelve columns with 36 decisions',()=>{
 const snapshot=syntheticPlannedMonthsMap();
 const graph=teamDecisionLayout(snapshot);
 assert.equal(graph.columns.length,12);
 assert.deepEqual(graph.columns.map(column=>column.decisions),Array(12).fill(3));
 assert.equal(graph.positions.size,36);
 assert.equal(graph.silhouettes.length,72);
 assert.equal(graph.columns[0].firstIndex,0);
 assert.equal(graph.columns[11].firstIndex,33);
 const first=graph.positions.get(snapshot.realNodes[0].id);
 const second=graph.positions.get(snapshot.realNodes[1].id);
 const fourth=graph.positions.get(snapshot.realNodes[3].id);
 assert.equal(first.x,second.x);
 assert.ok(second.y>first.y);
 assert.ok(fourth.x>first.x);
 assert.ok(graph.width>0&&graph.height>0);
});

test('layout refuses silhouette with missing real decision anchor',()=>{
 const snapshot=syntheticPlannedMonthsMap();
 const invalid={...snapshot,silhouettes:[{id:'m1',from:'not-a-real-node',month:snapshot.months[0]}]};
 assert.throws(()=>teamDecisionLayout(invalid),/INVALID_SILHOUETTE_LAYOUT/);
});

test('all planned months are reachable without a seven-month cutoff',()=>{
 const snapshot=syntheticPlannedMonthsMap();
 const first=windowTeamDecisionMap(snapshot,0,6);
 const second=windowTeamDecisionMap(snapshot,6,6);
 assert.equal(first.months.length,6);
 assert.equal(second.months.length,6);
 assert.equal(first.realNodes.length,18);
 assert.equal(second.realNodes.length,18);
 assert.deepEqual([...first.months,...second.months],snapshot.months);
 const firstIds=new Set(first.realNodes.map(n=>n.id));
 const lastIds=new Set(second.realNodes.map(n=>n.id));
 assert.equal([...firstIds].filter(id=>lastIds.has(id)).length,0);
 for(const window of [first,second]){
   const ids=new Set(window.realNodes.map(n=>n.id));
   assert.ok(window.realEdges.every(e=>ids.has(e.from)&&ids.has(e.to)));
   assert.ok(window.silhouettes.every(e=>ids.has(e.from)));
 }
});

test('pagination works for a 30-month recorded career without future guesses',()=>{
 const base=syntheticPlannedMonthsMap();
 const makeMonth=i=>new Date(Date.UTC(2024,i,15)).toISOString().slice(0,7);
 const months=Array.from({length:30},(_,i)=>makeMonth(i));
 const long={...base,months,realNodes:months.map((month,i)=>({
   id:'r'+(i+1),sequence:i+1,month,title:'Real decision '+i,
   choice:'Chosen '+i,observedCauseSequences:[],
 })),realEdges:months.slice(1).map((_,i)=>({
   from:'r'+(i+1),to:'r'+(i+2),kind:'chosen',
 })),silhouettes:[]};
 const pages=[0,6,12,18,24].map(start=>windowTeamDecisionMap(long,start,6));
 assert.deepEqual(pages.map(page=>page.months.length),[6,6,6,6,6]);
 assert.equal(pages.flatMap(page=>page.realNodes).length,30);
 assert.equal(pages.at(-1).realNodes.at(-1).id,'r30');
 for(const page of pages)assert.ok(teamDecisionLayout(page).width>0);
});
