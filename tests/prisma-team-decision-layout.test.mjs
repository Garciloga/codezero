import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticPlannedMonthsMap} from '../lib/detroid/team-decision-map.ts';
import {teamDecisionLayout,windowTeamDecisionMap} from '../app/components/prisma-team-decision-map/team-decision-layout.ts';

test('twelve authored months fill twelve columns with 36 decisions',()=>{
 const snapshot=syntheticSevenMonthMap();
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
 const snapshot=syntheticSevenMonthMap();
 const invalid={...snapshot,silhouettes:[{id:'m1',from:'not-a-real-node',month:snapshot.months[0]}]};
 assert.throws(()=>teamDecisionLayout(invalid),/INVALID_SILHOUETTE_LAYOUT/);
});
