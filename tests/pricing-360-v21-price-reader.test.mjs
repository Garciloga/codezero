import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {buildTestPriceManifest} from '../lib/commercial/pricing-360-financial-preflight.mjs';
import {collectTestPriceReadback} from '../lib/commercial/pricing-360-v21-price-reader.mjs';
const cat=JSON.parse(readFileSync(new URL('../lib/commercial/pricing-360-v2.json',import.meta.url),'utf8'));
const m=buildTestPriceManifest(cat);
test('read six test prices and their products, no writes',async()=>{let p=0,r=0;const result=await collectTestPriceReadback(m,{listPrices:async q=>({has_more:false,data:[{lookup_key:q.lookup_keys[0],livemode:false,product:'prod_fixture'+(++p)}]}),retrieveProduct:async id=>{r++;return {id,livemode:false}}});assert.equal(p,6);assert.equal(r,6);assert.equal(result.bindings.length,6);assert.deepEqual(result.errors,[]);assert.equal(result.canPurchase,false)});
test('missing, incomplete, duplicate, live price or live product fail closed',async()=>{for(const page of [{has_more:false,data:[]},{has_more:true,data:[]},{has_more:false,data:[{},{}]},{has_more:false,data:[{livemode:true}]}]){let calls=0;const x=await collectTestPriceReadback(m,{listPrices:async()=>page,retrieveProduct:async()=>{calls++;}});assert.equal(x.errors.length,6);assert.equal(x.bindings.length,0);assert.equal(calls,0);}
 const x=await collectTestPriceReadback(m,{listPrices:async q=>({has_more:false,data:[{livemode:false,lookup_key:q.lookup_keys[0],product:'prod_fixture'}]}),retrieveProduct:async id=>({id,livemode:true})});assert.equal(x.errors.length,6);assert.equal(x.bindings.length,0);
 await assert.rejects(collectTestPriceReadback(m.slice(0,5),{}),/QA_MANIFEST_INVALID/);
});
