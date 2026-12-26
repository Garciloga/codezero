import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionHandoff } from '../lib/business-operations/handoff.ts';
const at = '2026-11-01T14:00:00Z';
const base = () => ({id:'handoff-a',organizationId:'company-a',fromUserId:'sender',toUserId:'receiver',status:'draft',revision:0,requiredChecklistIds:['notes'],completedChecklistIds:[],updatedAt:at});
const sender = {organizationId:'company-a',userId:'sender'};
const receiver = {organizationId:'company-a',userId:'receiver'};
const move = (handoff,actor,action) => transitionHandoff(handoff,actor,{action,expectedRevision:handoff.revision,at});
test('offers, accepts and completes only with required checklist', () => {
  let h=move(base(),sender,'offer').handoff;
  assert.equal(h.status,'offered'); h=move(h,receiver,'accept').handoff;
  assert.throws(()=>move(h,receiver,'complete'),/HANDOFF_PENDING_CHECKLIST/);
  h={...h,completedChecklistIds:['notes']};
  const result=move(h,receiver,'complete');
  assert.equal(result.handoff.status,'completed');
  assert.equal(result.event.eventType,'handoff.complete');
  assert.equal(result.event.organizationId,'company-a');
  assert.equal(result.handoff.revision,3);
});
test('prevents cross-tenant, wrong actor and stale revision', () => {
  const h=base();
  assert.throws(()=>move(h,{organizationId:'company-b',userId:'sender'},'offer'),/HANDOFF_TENANT_SCOPE/);
  assert.throws(()=>move(h,receiver,'offer'),/HANDOFF_FORBIDDEN_ACTOR/);
  assert.throws(()=>transitionHandoff(h,sender,{action:'offer',expectedRevision:10,at}),/HANDOFF_REVISION_CONFLICT/);
});
test('only legal transitions are allowed; rejection may be reoffered', () => {
  const h=base();
  assert.throws(()=>move(h,sender,'complete'),/HANDOFF_INVALID_TRANSITION/);
  const offered=move(h,sender,'offer').handoff;
  const rejected=move(offered,receiver,'reject').handoff;
  assert.equal(move(rejected,sender,'offer').handoff.status,'offered');
  assert.equal(move(rejected,sender,'cancel').handoff.status,'cancelled');
  assert.throws(()=>move(offered,sender,'accept'),/HANDOFF_FORBIDDEN_ACTOR/);
});
test('invalid data and timestamps fail closed without mutating original record', () => {
  const h=base();
  assert.throws(()=>move({...h,toUserId:'sender'},sender,'offer'),/HANDOFF_INVALID_RECORD/);
  assert.throws(()=>transitionHandoff(h,sender,{action:'offer',expectedRevision:0,at:'bad'}),/HANDOFF_INVALID_TIMESTAMP/);
  assert.equal(h.status,'draft');assert.equal(h.revision,0);
});
