import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {legacyEnterprisePromotion} from '../lib/harkat/commercial-transition-guard.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('review dossier is not an authorized attachment',()=>{
 const m=JSON.parse(read('assets/harkat-commercial/dossier-v21-review.json'));
 const d=JSON.parse(read('assets/harkat-commercial/template-v21-draft.json'));
 const c=JSON.parse(read('lib/commercial/pricing-360-v2.json'));
 assert.equal(m.catalogVersion,c.version);assert.equal(m.status,'internal_review_only');assert.equal(m.sendEnabled,false);assert.equal(m.approvedForExternalDistribution,false);assert.equal(m.containsInternalPricing,true);assert.match(m.sha256,/^[a-f0-9]{64}$/);assert.deepEqual(d.attachments,[]);
});
test('known legacy offer blocked before both prepare and queue RPCs',()=>{
 const s=read('lib/harkat/commercial-template-server.ts');
 const a=s.slice(s.indexOf('export async function prepareCommercialTemplate'),s.indexOf('export async function queueCommercialTemplate'));
 const b=s.slice(s.indexOf('export async function queueCommercialTemplate'));
 for(const fn of [a,b]){assert.ok(fn.indexOf('if(legacyEnterprisePromotion(')>=0);assert.ok(fn.indexOf('if(legacyEnterprisePromotion(')<fn.indexOf('await loadCommercialTemplate'));assert.ok(fn.indexOf('if(legacyEnterprisePromotion(')<fn.indexOf('admin.rpc('));}
});
