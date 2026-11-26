import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moduleDisposition,quotePricing360} from '../lib/commercial/pricing-360-quote.mjs';
const catalog=JSON.parse(readFileSync(new URL('../lib/commercial/pricing-360-v2.json',import.meta.url),'utf8'));
const q=(plan,seats,interval,modules=[])=>quotePricing360(catalog,{plan,seats,interval,modules});
test('annual and monthly exact MXN cents',()=>{
 assert.equal(q('essential',50,'year').baseIntervalCents,2832000);
 assert.equal(q('360',50,'year').baseIntervalCents,7152000);
 assert.equal(q('360',50,'month').baseIntervalCents,745000);
 assert.equal(q('360',50,'year').annualSavingsCents,1788000);
});
test('seat constraints and interval validation',()=>{
 for(const [plan,seats] of [['free',6],['essential',4],['360',5.2],['360',100001]])assert.throws(()=>q(plan,seats,'year'),/INVALID_SEATS/);
 assert.throws(()=>q('360',5,'weekly'),/INVALID_INTERVAL/);
 assert.throws(()=>q('bogus',5,'year'),/UNKNOWN_PLAN/);
 assert.equal(q('free',5,'year').baseIntervalCents,0);
});
test('cumulative inclusions and no double billing',()=>{
 assert.equal(moduleDisposition(catalog,'professional','time_tracking'),'included_target');
 assert.equal(moduleDisposition(catalog,'free','time_tracking'),'limited');
 assert.equal(moduleDisposition(catalog,'essential','prisma'),'separate_quote');
 const a=q('360',5,'year',['prisma','prisma']);
 assert.deepEqual(a.includedModules,['prisma']);
 assert.equal(a.baseIntervalCents,715200);
 assert.throws(()=>q('free',5,'year',['performance']),/FREE_MODULE_NOT_AVAILABLE/);
 assert.throws(()=>q('360',5,'year',['bogus']),/UNKNOWN_PLAN_OR_MODULE/);
});
test('unknown prices, enterprise and no live purchase or entitlement',()=>{
 const a=q('360',5,'year',['inventory_office']);
 assert.deepEqual(a.pendingModules,['inventory_office']);
 assert.equal(a.requiresCustomQuote,true);
 assert.equal(q('enterprise',5,'month').requiresCustomQuote,true);
 for(const p of catalog.plans){
  const b=q(p.key,p.minSeats,'year');
  assert.equal(b.canPurchase,false);
  assert.equal(b.grantsEntitlements,false);
  assert.equal(b.finalTotalCents,null);
  assert.equal(b.excludesTax,true);
 }
 assert.equal(new Set(catalog.modules.map(m=>m.key)).size,catalog.modules.length);
});

test('customer simulator uses v2 engine and keeps legacy tools out of read-only production',()=>{
 const root='../app/teams/[organizationId]/cotizador-modular/';
 const page=readFileSync(new URL(root+'page.tsx',import.meta.url),'utf8');
 const ui=readFileSync(new URL(root+'pricing-360-preview.tsx',import.meta.url),'utf8');
 assert.match(page,/<Pricing360Preview\b[^>]*\/>/);
 assert.match(page,/!productionReadOnly&&<details/);
 assert.match(ui,/quotePricing360\(catalog/);
 assert.match(ui,/No se genera ningún cobro/);
 assert.doesNotMatch(ui,/\/api\/stripe|\/checkout/);
});
