import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {validateMarketingDraft} from '../lib/commercial/pricing-360-v21-marketing-review.mjs';
import {legacyEnterprisePromotion} from '../lib/harkat/commercial-transition-guard.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const draft=JSON.parse(read('assets/harkat-commercial/template-v21-draft.json'));
const cat=JSON.parse(read('lib/commercial/pricing-360-v2.json'));
const policy=JSON.parse(read('lib/commercial/pricing-360-v21-marketing-policy.json'));
test('four transition drafts have no price, old link or attachment and cannot send',()=>{
 assert.equal(draft.catalogVersion,cat.version);assert.equal(draft.sendEnabled,false);assert.deepEqual(draft.attachments,[]);
 assert.deepEqual(draft.templates.map(t=>t.locale),['es','en','pt','fr']);
 for(const t of draft.templates){const r=validateMarketingDraft(cat,policy,{...t,text:t.subject+'\n'+t.body});assert.deepEqual(r.reasons,[]);assert.equal(r.canSend,false);assert.deepEqual(legacyEnterprisePromotion({...t,attachments:[]}),[]);assert.match(t.body,/https:\/\/garciloga\.com\/contact/);}
});
test('worker guard precedes file retrieval and network boundary',()=>{
 const s=read('lib/harkat/communications-delivery-server.ts');const a=s.indexOf('if(legacyEnterprisePromotion(');assert.ok(a>=0);assert.ok(a<s.indexOf('const downloaded=await'));assert.ok(a<s.indexOf('providerStarted=true'));assert.ok(s.includes('PRE_DISPATCH_'));
});
