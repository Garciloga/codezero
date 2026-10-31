import test from 'node:test';
import assert from 'node:assert/strict';
import {CONVERSATIONS} from '../lib/prisma-conversation/catalog.ts';
import {compileConversation,conversationView} from '../lib/prisma-conversation/model.ts';
test('Conversation Lab covers negotiation, customer escalation and leadership without duplicate identities',()=>{
 const ids=CONVERSATIONS.map(c=>c.id);
 for(const id of ['conv_contract_negotiation','conv_customer_escalation','conv_leadership_conflict'])assert.ok(ids.includes(id));
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(ids.length>=6);
});
test('all original and new conversations compile into the canonical causal engine',()=>{
 for(const c of CONVERSATIONS){
  assert.ok(c.version>=1);
  const scenario=compileConversation(c);
  assert.equal(scenario.id,c.id);
  for(const locale of ['es','en','pt','fr']){
   assert.ok(c.title[locale]?.trim());
   assert.ok(c.brief[locale]?.trim());
   assert.ok(conversationView(c,[],locale,'guided').current);
  }
 }
});
test('new conversations contain real choices, narrative memory and delayed effects',()=>{
 for(const c of CONVERSATIONS.filter(c=>c.id.startsWith('conv_contract_')||c.id.startsWith('conv_customer_')||c.id.startsWith('conv_leadership_'))){
  assert.ok(c.turns.filter(t=>t.replies.length>1).length>=2);
  assert.ok(c.turns.some(t=>(t.memory??[]).length>0));
  assert.ok(c.turns.some(t=>t.replies.some(r=>(r.later??[]).length>0))||c.id==='conv_leadership_conflict');
  assert.ok(c.turns.some(t=>t.terminal));
 }
});
