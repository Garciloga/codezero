import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {validateMarketingDraft} from '../lib/commercial/pricing-360-v21-marketing-review.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../lib/commercial/'+p,import.meta.url),'utf8'));
const c=read('pricing-360-v2.json'),p=read('pricing-360-v21-marketing-policy.json');
const q=(text,extra={})=>validateMarketingDraft(c,p,{text,locale:'es',scope:'enterprise_acquisition',...extra});
test('safe transition copy in all supported languages, no authorization',()=>{for(const locale of ['es','en','pt','fr']){const r=q(p.allowedTransitionCopy[locale],{locale});assert.deepEqual(r.reasons,[]);assert.equal(r.canPublish,false);assert.equal(r.canSend,false)}});
test('old offer, unapproved price promotion and checkout flagged',()=>{for(const s of ['Enterprise Base desde $40 MXN','Core $19','80 por empleado','$59 al mes','59 MXN por empleado','20% de descuento','Contratar ahora','https://garciloga.com/teams/seats','checkout'])assert.ok(q(s).reasons.length);assert.ok(q('Todos los módulos',{claimsAvailableModules:true}).reasons.length)});
test('separate price contexts not rewritten; drift rejected',()=>{assert.deepEqual(q('Starter $249',{scope:'individual_training'}).reasons,[]);assert.deepEqual(q('Talent $199',{scope:'talent'}).reasons,[]);assert.throws(()=>validateMarketingDraft(c,{...p,prices:p.prices.map(x=>x.key==='essential'?{...x,monthlyCents:7375}:x)},{text:'hola',locale:'es',scope:'enterprise_acquisition'}),/COMMERCIAL_PRICE_DRIFT/)});
