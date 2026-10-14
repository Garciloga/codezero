import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {validSeatPrice, validSeatQuantity} from "../lib/seat-policy.ts";

// Isolated server handler contract. No Stripe API, user records, email,
// production database, charges, or remote SQL are used by these fixtures.
let currentOrder=null;
let currentContractReference="sub_seats_fixture";
let contractRevocationRows=1;
const operations=[];
const db={
  from(table){
    const filters={};
    return {
      select(){return this;},
      eq(field,value){filters[field]=value;return this;},
      async maybeSingle(){
        if(table==="organization_contracts")return {data:currentContractReference===null?null:{reference:currentContractReference},error:null};
        if(table!=="company_seat_orders")throw Error("Unexpected select "+table);
        const found=currentOrder && (
          filters.id===currentOrder.id ||
          (filters.stripe_subscription_id && filters.stripe_subscription_id===currentOrder.stripe_subscription_id)
        );
        return {data:found?currentOrder:null,error:null};
      },
      update(values,options){
        const scoped={};
        const query={
          eq(field,value){scoped[field]=value;return query;},
          then(resolve,reject){
            operations.push({operation:"update",table,values,options,filters:scoped});
            return Promise.resolve({error:null,count:table==="organization_contracts"?contractRevocationRows:null}).then(resolve,reject);
          }
        };
        return query;
      }
    };
  },
  async rpc(name,args){
    operations.push({operation:"rpc",name,args});
    return {data:"org_fixture",error:null};
  }
};
const deps={
  "server-only":{},
  stripe:{__esModule:true,default:class StripeFixture{}},
  "./admin":{createAdminSupabase:()=>db},
  "./modular-offers":{BASE_PRICES:{starter:24900,pro:69900}},
  "./seat-policy":{validSeatPrice,validSeatQuantity}
};
const code=ts.transpileModule(fs.readFileSync("lib/seat-billing.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText;
const moduleObj={exports:{}};
new Function("require","module","exports",code)(name=>{
  if(!Object.hasOwn(deps,name))throw Error("Unmocked dependency "+name);
  return deps[name];
},moduleObj,moduleObj.exports);
const {syncSeatSubscription}=moduleObj.exports;
const envStarter=process.env.STRIPE_STARTER_PRICE_ID;
const envPro=process.env.STRIPE_PRO_PRICE_ID;
process.env.STRIPE_STARTER_PRICE_ID="price_starter";
process.env.STRIPE_PRO_PRICE_ID="price_pro";

const baseItem=(id="price_starter")=>({
  price:{id,currency:"mxn",unit_amount:id==="price_pro"?69900:24900,billing_scheme:"per_unit",
    recurring:{interval:"month",interval_count:1,usage_type:"licensed"}},
  quantity:5,current_period_end:1794000000
});
const subscription=(items=[baseItem()],metadata={})=>({
  id:"sub_seats_fixture",customer:"cus_seats_fixture",
  status:"active",latest_invoice:{status:"paid"},
  metadata,items:{data:items}
});
const stripe={invoices:{retrieve:async()=>({status:"paid"})}};
const order=({linked=false,org=true}={})=>({
  id:"order_fixture",requester_id:"owner_fixture",
  organization_id:org?"org_fixture":null,
  stripe_customer_id:"cus_seats_fixture",
  stripe_subscription_id:linked?"sub_seats_fixture":null
});
test("linked paid enterprise seat subscription updates exactly one scoped order",async()=>{
  currentOrder=order({linked:true});operations.length=0;
  assert.equal(await syncSeatSubscription(stripe,subscription()),true);
  const calls=operations.filter(x=>x.operation==="rpc");
  assert.equal(calls.length,1);
  assert.equal(calls[0].name,"sync_company_seat_subscription");
  assert.equal(calls[0].args.p_order,"order_fixture");
  assert.equal(calls[0].args.p_seats,5);
  assert.equal(calls[0].args.p_paid,true);
  assert.equal(operations.filter(x=>x.operation==="update").length,0);
});
test("unlinked seat order requires original requester identity, not metadata order ID alone",async()=>{
  for(const actor of [undefined,"other_fixture"]){
    currentOrder=order();operations.length=0;
    const metadata={garciloga_seat_order:"order_fixture"};
    if(actor!==undefined)metadata.user_id=actor;
    await assert.rejects(()=>syncSeatSubscription(stripe,subscription([baseItem()],metadata)),
      /SEAT_ORDER_REQUESTER_MISMATCH/);
    assert.equal(operations.length,0);
  }
  currentOrder=order();operations.length=0;
  assert.equal(await syncSeatSubscription(stripe,subscription([baseItem()],{
    garciloga_seat_order:"order_fixture",user_id:"owner_fixture"
  })),true);
  assert.equal(operations.filter(x=>x.operation==="rpc").length,1);
});
test("ambiguous base-price items cannot grant or alter team seats",async()=>{
  for(const items of [
    [baseItem(),baseItem("price_pro")],
    [baseItem(),baseItem()],
    []
  ]){
    currentOrder=order({linked:true});operations.length=0;
    assert.equal(await syncSeatSubscription(stripe,subscription(items)),true);
    assert.equal(operations.filter(x=>x.operation==="rpc").length,0);
    const revoke=operations.find(x=>x.operation==="update");
    assert.equal(revoke?.table,"organization_contracts");
    assert.equal(revoke?.values.active,false);
    assert.equal(revoke?.filters.organization_id,"org_fixture");
  }
});
test("mismatched Stripe customer cannot change an existing company contract",async()=>{
  currentOrder={...order({linked:true}),stripe_customer_id:"cus_different"};
  operations.length=0;
  await assert.rejects(()=>syncSeatSubscription(stripe,subscription()),/SEAT_OWNER_MISMATCH/);
  assert.equal(operations.length,0);
});
test("pending Stripe update preserves previously paid seat capacity",async()=>{
  currentOrder=order({linked:true});operations.length=0;
  assert.equal(await syncSeatSubscription(stripe,{...subscription(),pending_update:{}}),true);
  assert.equal(operations.length,0);
});
test("deleted subscription revokes paid seat access even with pending quantity update",async()=>{
  currentOrder=order({linked:true});operations.length=0;
  const snapshot={...subscription(),pending_update:{items:[]},status:"canceled"};
  assert.equal(await syncSeatSubscription(stripe,snapshot,true),true);
  const calls=operations.filter(x=>x.operation==="rpc");
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.p_active,false);
  assert.equal(calls[0].args.p_paid,true);
});

test("canceled subscription without a deletion event cannot bypass revocation with pending_update",async()=>{
  currentOrder=order({linked:true});operations.length=0;
  const snapshot={...subscription(),pending_update:{items:[]},status:"canceled"};
  assert.equal(await syncSeatSubscription(stripe,snapshot),true);
  const calls=operations.filter(x=>x.operation==="rpc");
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.p_active,false);
});

test("deleted subscription with pending_update and invalid items revokes organization directly",async()=>{
  currentOrder=order({linked:true});operations.length=0;
  const snapshot={...subscription([]),pending_update:{items:[]},status:"canceled"};
  assert.equal(await syncSeatSubscription(stripe,snapshot,true),true);
  assert.equal(operations.filter(x=>x.operation==="rpc").length,0);
  const revoked=operations.filter(x=>x.operation==="update");
  assert.equal(revoked.length,1);
  assert.equal(revoked[0].table,"organization_contracts");
  assert.equal(revoked[0].values.active,false);
  assert.equal(revoked[0].filters.organization_id,"org_fixture");
});

test("stale enterprise subscription events cannot alter a newer contract reference",async()=>{
  for(const reference of ["sub_newer",null]){
    currentOrder=order({linked:true});currentContractReference=reference;
    operations.length=0;
    await assert.rejects(
      ()=>syncSeatSubscription(stripe,{...subscription(),status:"canceled"},true),
      /SEAT_CONTRACT_SUBSCRIPTION_MISMATCH/
    );
    assert.equal(operations.length,0);
  }
  currentContractReference="sub_seats_fixture";
});
test("invalid seat revocation is scoped to the same Stripe contract reference",async()=>{
  currentOrder=order({linked:true});currentContractReference="sub_seats_fixture";
  contractRevocationRows=1;operations.length=0;
  assert.equal(await syncSeatSubscription(stripe,subscription([]),true),true);
  const revoked=operations.find(x=>x.operation==="update");
  assert.equal(revoked?.options?.count,"exact");
  assert.equal(revoked?.filters?.organization_id,"org_fixture");
  assert.equal(revoked?.filters?.reference,"sub_seats_fixture");
  assert.equal(revoked?.values.active,false);
});
test("contract replacement race on revoke raises retryable error",async()=>{
  currentOrder=order({linked:true});currentContractReference="sub_seats_fixture";
  contractRevocationRows=0;operations.length=0;
  await assert.rejects(()=>syncSeatSubscription(stripe,subscription([]),true),
    /SEAT_CONTRACT_LINK_CHANGED/);
  assert.equal(operations.filter(x=>x.operation==="rpc").length,0);
  contractRevocationRows=1;
});
test.after(()=>{
  if(envStarter===undefined)delete process.env.STRIPE_STARTER_PRICE_ID;
  else process.env.STRIPE_STARTER_PRICE_ID=envStarter;
  if(envPro===undefined)delete process.env.STRIPE_PRO_PRICE_ID;
  else process.env.STRIPE_PRO_PRICE_ID=envPro;
});
