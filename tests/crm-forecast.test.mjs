import test from "node:test";
import assert from "node:assert/strict";
import {crmForecast,crmFormatCents,CRM_STAGE_WEIGHTS} from "../lib/crm/forecast.ts";

test("forecast never sums MXN and USD and excludes closed deals from open",()=>{
  const rows=[
    {currency:"MXN",stage:"qualification",amount_cents:"10001",opportunity_count:1},
    {currency:"MXN",stage:"proposal",amount_cents:"20000",opportunity_count:2},
    {currency:"MXN",stage:"won",amount_cents:"10000",opportunity_count:1},
    {currency:"USD",stage:"negotiation",amount_cents:"10000",opportunity_count:1},
    {currency:"USD",stage:"lost",amount_cents:"9000",opportunity_count:1},
  ];
  const [mxn,usd]=crmForecast(rows);
  assert.deepEqual([mxn.currency,usd.currency],["MXN","USD"]);
  assert.equal(mxn.openCents,"30001");
  assert.equal(mxn.weightedOpenCents,"11000");
  assert.equal(mxn.wonCents,"10000");
  assert.equal(mxn.openCount,3);
  assert.equal(usd.weightedOpenCents,"7500");
  assert.equal(usd.lostCents,"9000");
});
test("int precision is preserved above the IEEE-754 safe integer limit",()=>{
  const out=crmForecast([{currency:"MXN",stage:"won",amount_cents:"9007199254740993",opportunity_count:"1"}]);
  assert.equal(out[0].wonCents,"9007199254740993");
  assert.equal(crmFormatCents("9007199254740993","MXN"),"MXN 90,071,992,547,409.93");
});
test("invalid currency, stage, amount or unsafe count aborts aggregation",()=>{
  const row={currency:"MXN",stage:"proposal",amount_cents:"100",opportunity_count:1};
  assert.throws(()=>crmForecast([{...row,currency:"GBP"}]));
  assert.throws(()=>crmForecast([{...row,stage:"__proto__"}]));
  assert.throws(()=>crmForecast([{...row,amount_cents:"-10"}]));
  assert.throws(()=>crmForecast([{...row,opportunity_count:"9007199254740993"}]));
  assert.throws(()=>crmForecast([{...row,amount_cents:Number.MAX_SAFE_INTEGER+2}]));
  assert.deepEqual(crmForecast([]),[]);
});
test("probabilities are explicitly illustrative and cover declared sales stages",()=>{
  assert.deepEqual(Object.keys(CRM_STAGE_WEIGHTS),[
    "qualification","discovery","proposal","negotiation","won","lost"
  ]);
  assert.equal(CRM_STAGE_WEIGHTS.won,100);
  assert.equal(CRM_STAGE_WEIGHTS.lost,0);
});

test("aggregate opportunity counts cannot overflow JS safe integer even when rows are individually valid",()=>{
  const base={currency:"MXN",stage:"proposal",amount_cents:"1"};
  const max=String(Number.MAX_SAFE_INTEGER);
  assert.throws(()=>crmForecast([
    {...base,opportunity_count:max},
    {...base,opportunity_count:"1"},
  ]),/CRM_FORECAST_COUNT_OVERFLOW/);
  // Each currency keeps its own count, avoiding invalid cross-currency sums.
  const valid=crmForecast([
    {...base,opportunity_count:max},
    {...base,currency:"USD",opportunity_count:max},
  ]);
  assert.equal(valid[0].openCount,Number.MAX_SAFE_INTEGER);
  assert.equal(valid[1].openCount,Number.MAX_SAFE_INTEGER);
});
