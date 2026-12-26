import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROLE_WORKFLOWS} from '../lib/career-role-workflows.ts';
import {DETROID_AUTHORED_SCENARIOS} from '../lib/detroid/scenarios/index.ts';
import {DETROID_CAREER_ROUTES} from '../lib/detroid/scenarios/career-routes.ts';

test('career routes include Customer Success → Account Manager and use canonical roles',()=>{
  assert.ok(DETROID_CAREER_ROUTES.some(r=>r.from==='customer_success'&&r.to==='account_manager'));
  for(const r of DETROID_CAREER_ROUTES){
    assert.ok(r.from in ROLE_WORKFLOWS,`${r.id} from`);
    assert.ok(r.to in ROLE_WORKFLOWS,`${r.id} to`);
    assert.notEqual(r.from,r.to);
  }
  assert.equal(new Set(DETROID_CAREER_ROUTES.map(r=>r.id)).size,DETROID_CAREER_ROUTES.length);
});

test('every route step points to an existing candidate chapter node, in stage order',()=>{
  for(const r of DETROID_CAREER_ROUTES){
    assert.ok(r.steps.length>=4,`${r.id} too short to be a route`);
    let prev=1;
    for(const st of r.steps){
      assert.ok(st.chapterNumber>prev,`${r.id} chapter ${st.chapterNumber} out of order`);
      prev=st.chapterNumber;
      const s=DETROID_AUTHORED_SCENARIOS[st.chapterNumber-1];
      assert.ok(s,`${r.id} chapter ${st.chapterNumber} missing`);
      const node=s.nodes.find(n=>n.id===st.focusNode);
      assert.ok(node,`${r.id}: ${s.id} has no node ${st.focusNode}`);
      assert.ok(!node.terminal&&node.choices.length>1,`${r.id}: ${st.focusNode} is not a real decision`);
      assert.ok(st.bridgeEs.length>20);
    }
  }
});

test('routes never grant roles and require human review',()=>{
  for(const r of DETROID_CAREER_ROUTES){
    assert.equal(r.grantsRoleChange,false);
    assert.equal(r.humanReviewRequired,true);
  }
});

test('career routes stay editor-only (not imported by runtime or API)',()=>{
  for(const f of ['lib/detroid/scenarios/index.ts','lib/detroid/server.ts','lib/detroid/scenarios/public-catalog.ts'])
    assert.doesNotMatch(readFileSync(f,'utf8'),/career-routes/);
});
