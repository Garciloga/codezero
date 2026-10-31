import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Conversation Lab exposes three new professional settings via the existing catalog',()=>{
 const catalog=read('lib/prisma-conversation/catalog.ts');
 assert.ok(catalog.includes("import {EXTENDED_CONVERSATIONS} from './extended-catalog.ts'"));
 assert.ok(catalog.includes('...EXTENDED_CONVERSATIONS'));
 const add=read('lib/prisma-conversation/extended-catalog.ts');
 for(const key of ['conv_contract_negotiation','conv_customer_escalation','conv_leadership_conflict'])
  assert.ok(add.includes("id:'"+key+"'"));
 assert.ok(add.includes('EXTENDED_CONVERSATIONS'));
});
test('new scenarios preserve multilingual authored choices, memory and delayed effects',()=>{
 const text=read('lib/prisma-conversation/extended-catalog.ts');
 assert.ok((text.match(/version:1,start:'open'/g)||[]).length===3);
 assert.ok((text.match(/terminal:true/g)||[]).length>=3);
 assert.ok((text.match(/memory:\[/g)||[]).length>=3);
 assert.ok((text.match(/later:\[/g)||[]).length>=2);
 assert.ok(text.includes('const T=(es:string,en:string,pt:string,fr:string)'));
});
test('all new cases use the canonical replay contract and do not create official competency ratings',()=>{
 const model=read('lib/prisma-conversation/model.ts');
 const player=read('app/detroid/conversaciones/page.tsx');
 assert.ok(model.includes('validateScenario(scenario)'));
 assert.ok(model.includes("evidenceClass: 'simulation'"));
 assert.ok(player.includes('personalDetroidSession()'));
 assert.ok(player.includes('CONVERSATIONS.map'));
 const add=read('lib/prisma-conversation/extended-catalog.ts');
 assert.ok(!/from ['"](?:openai|anthropic)/.test(add));
});
