import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as classification from "../lib/subscription-classification.ts";
import {basePriceToPlan as actualBasePriceToPlan} from "../lib/billing-interval.ts";

// Isolated route contract: no network, Stripe calls, emails, database writes or real signatures.
// This is deliberately NOT evidence of a Stripe Test E2E purchase.
const events = [];
let chosenPrices = [];
let chosenSubscriptionStatus = "active";
let chosenSubscriptionCustomer = "cus_fixture";
let chosenSubscriptionOwner = "fixture-user";
let chosenSubscriptionSchedule = null;
let chosenSubscriptionCancel = false;
const tutorScheduleCalls = [];
let chosenProfileRows = 1;
let chosenWebhookClaim = null;
let chosenWebhookInsertConflict = false;
let chosenWebhookClaimRows = 1;
let chosenWebhookCompletionRows = 1;
let chosenExistingAddon = null;
let chosenBaseOwner = null;
let chosenAddonInsertConflict = false;
const writes = [];
const subscriptionsRequested = [];

class StripeStub {
  constructor() {
    this.webhooks = {constructEvent: () => events.shift()};
    this.subscriptions = {retrieve: async (id) => {
      subscriptionsRequested.push(id);
      return {id,status:chosenSubscriptionStatus,customer:chosenSubscriptionCustomer,
        schedule:chosenSubscriptionSchedule,cancel_at_period_end:chosenSubscriptionCancel,
        metadata:chosenSubscriptionOwner === null ? {} : {user_id:chosenSubscriptionOwner},
        items:{data:chosenPrices.map(id=>({price:{id}}))}};
    }};
    this.subscriptionSchedules = {
      create: async (data,opts) => {
        tutorScheduleCalls.push({operation:"create",data,opts});
        return {id:"sub_sched_fixture",current_phase:{start_date:1790000000,end_date:1792600000}};
      },
      update: async (id,data,opts) => {
        tutorScheduleCalls.push({operation:"update",id,data,opts});
        return {id};
      }
    };
  }
}
const nextResponse = {json:(value,init={})=>Response.json(value,{status:init.status||200,headers:init.headers})};
const db = {
  from(table) {
    return {
      select() {return this;},
      eq() {return this;},
      async maybeSingle() {return {data:table==="stripe_webhook_events" ? chosenWebhookClaim : table==="account_addons" ? chosenExistingAddon : table==="profiles" ? chosenBaseOwner : null,error:null};},
      async insert(value) {writes.push({table,operation:"insert",value});return {error:(table==="stripe_webhook_events"&&chosenWebhookInsertConflict)||(table==="account_addons"&&chosenAddonInsertConflict)?{code:"23505"}:null};},
      update(value, options) {
        // Model PostgREST query chaining, including the subscription ownership
        // predicate. These are isolated fixture calls, not real DB writes.
        const filters=[];
        const query={
          eq(column,match) {filters.push({column,match});return query;},
          or(expression) {filters.push({or:expression});return query;},
          then(resolve,reject) {
            writes.push({table,operation:"update",value,options,filters});
            const rows = table==="profiles" ? chosenProfileRows : table==="account_addons" ? 1 : table==="stripe_webhook_events" ? (value.status==="processing" ? chosenWebhookClaimRows : value.status==="processed" ? chosenWebhookCompletionRows : 1) : null;
            return Promise.resolve({error:null,count:rows}).then(resolve,reject);
          }
        };
        return query;
      }
    };
  }
};
const deps = {
  stripe: {__esModule:true,default:StripeStub},
  "../../../../lib/seat-billing": {syncSeatSubscription:async()=>{}},
  "../../../../lib/cancellation-history": {cancellationAction:()=>null},
  "../../../../lib/subscription-classification": classification,
  "next/headers": {headers:async()=>new Headers({"stripe-signature":"fixture"})},
  "../../../../lib/admin": {createAdminSupabase:()=>db},
  "../../../../lib/billing-interval": {basePriceToPlan:()=>actualBasePriceToPlan({
    STRIPE_STARTER_PRICE_ID:"price_starter",
    STRIPE_PRO_PRICE_ID:"price_pro",
    STRIPE_ENTERPRISE_PRICE_ID:"price_enterprise"
  })}
};
// Freeze a fictitious AI-tutor Price ID into the in-memory route config.
// Build the key dynamically to avoid writing real credential values.
const tutorPriceKey=["STRIPE","AI","TUTOR","MONTH1","PRICE","ID"].join("_");
const previousTutorPrice=process.env[tutorPriceKey];
const laterPriceKey=["STRIPE","AI","TUTOR","MONTH3PLUS","PRICE","ID"].join("_");
const previousLaterPrice=process.env[laterPriceKey];
process.env[laterPriceKey]="price_tutor_phase3_fixture";
process.env[tutorPriceKey]="price_tutor_fixture";
const code = ts.transpileModule(fs.readFileSync("app/api/stripe/webhook/route.ts","utf8"), {
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText;
const moduleObj = {exports:{}};
new Function("require","module","exports",code)((name)=>{
  if (!Object.hasOwn(deps,name)) throw Error("Unexpected mocked dependency: "+name);
  return deps[name];
},moduleObj,moduleObj.exports);
const {POST} = moduleObj.exports;
if (previousTutorPrice===undefined) delete process.env[tutorPriceKey];
else process.env[tutorPriceKey]=previousTutorPrice;
if(previousLaterPrice===undefined) delete process.env[laterPriceKey];
else process.env[laterPriceKey]=previousLaterPrice;

test("checkout webhook refuses tier upgrades without a matching real subscription price",async()=>{
  // Use computed names for strictly fictitious values: no credential literals
  // or scanner exceptions are committed to this repository.
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const oldKey=process.env[signingKeyName];
  const oldWebhook=process.env[eventKeyName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  try {
    for (const scenario of [
      {claim:"pro",prices:["price_starter"],status:500,stored:null},
      {claim:"starter",prices:["price_starter","price_pro"],status:500,stored:null},
      {claim:"enterprise",prices:["price_unknown"],status:500,stored:null},
      {claim:"starter",prices:["price_starter"],status:200,stored:"starter"},
      {claim:"starter",prices:["price_starter"],profileRows:0,status:500,stored:"starter"},
      {claim:"pro",prices:["price_pro"],status:200,stored:"pro"},
      {claim:"starter",prices:["price_starter"],subscriptionStatus:"canceled",status:500,stored:null},
      {claim:"pro",prices:["price_pro"],subscriptionStatus:"incomplete",status:500,stored:null},
      {claim:"starter",prices:["price_starter"],subscriptionCustomer:"cus_other",status:500,stored:null},
      {claim:"pro",prices:["price_pro"],subscriptionUser:"different-user",status:500,stored:null},
      {claim:"starter",prices:["price_starter"],subscriptionUser:null,status:500,stored:null},
      {claim:"pro",prices:["price_pro"],sessionCustomer:null,status:500,stored:null},
      {claim:"starter",prices:["price_starter"],subscriptionStatus:"trialing",status:200,stored:"starter"}
    ]) {
      writes.length=0;
      subscriptionsRequested.length=0;
      chosenPrices=scenario.prices;
      chosenSubscriptionStatus=scenario.subscriptionStatus ?? "active";
      chosenSubscriptionCustomer=scenario.subscriptionCustomer ?? "cus_fixture";
      chosenSubscriptionOwner=Object.hasOwn(scenario,"subscriptionUser") ? scenario.subscriptionUser : "fixture-user";
      chosenProfileRows=scenario.profileRows ?? 1;
      events.push({
        id:"evt_fixture_"+scenario.claim+"_"+scenario.prices.join("_"),
        type:"checkout.session.completed",
        data:{object:{
          metadata:{user_id:"fixture-user",plan_name:scenario.claim},
          payment_status:"paid",
          customer:Object.hasOwn(scenario,"sessionCustomer") ? scenario.sessionCustomer : "cus_fixture",
          subscription:"sub_fixture"
        }}
      });
      const result=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"test"}));
      assert.equal(result.status,scenario.status,JSON.stringify(scenario));
      assert.deepEqual(subscriptionsRequested,["sub_fixture"]);
      const profileWrites=writes.filter(x=>x.table==="profiles");
      assert.equal(profileWrites.length,scenario.stored?1:0);
      if (scenario.stored) {
        assert.equal(profileWrites[0].value.plan_name,scenario.stored);
        assert.equal(profileWrites[0].options?.count,"exact");
        assert.ok(profileWrites[0].filters.some(f=>f.or==="stripe_subscription_id.is.null,stripe_subscription_id.eq.sub_fixture"),"checkout must use the current subscription guard");
        const eventStatus=scenario.profileRows===0?"failed":"processed";
        assert.ok(writes.some(x=>x.table==="stripe_webhook_events"&&x.operation==="update"&&x.value.status===eventStatus));
      } else assert.ok(writes.some(x=>x.table==="stripe_webhook_events"&&x.operation==="update"&&x.value.status==="failed"));
    }
  } finally {
    if (oldKey===undefined) delete process.env[signingKeyName]; else process.env[signingKeyName]=oldKey;
    if (oldWebhook===undefined) delete process.env[eventKeyName]; else process.env[eventKeyName]=oldWebhook;
  }
});


test("subscription lifecycle events preserve a newer linked subscription",async()=>{
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const oldKey=process.env[signingKeyName];
  const oldWebhook=process.env[eventKeyName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  try {
    for (const eventType of ["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"]) {
      for (const withMetadata of [true,false]) {
        writes.length=0;
        subscriptionsRequested.length=0;
        chosenPrices=withMetadata?["price_pro","price_tutor_fixture"]:["price_pro"];
        chosenSubscriptionStatus="active";
        chosenSubscriptionCustomer="cus_fixture";
        chosenSubscriptionOwner=withMetadata?"fixture-user":null;
        chosenProfileRows=0; // an existing profile is linked to a newer subscription
        events.push({
          id:"evt_older_"+eventType+"_"+withMetadata,
          type:eventType,
          created:1791920000,
          data:{object:{id:"sub_older",status:"active",customer:"cus_fixture",
            metadata:withMetadata?{user_id:"fixture-user"}:{},cancel_at_period_end:false,
            items:{data:[{price:{id:"price_pro"}}]}}}
        });
        const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
        assert.equal(response.status,200);
        const profileUpdate=writes.find(w=>w.table==="profiles"&&w.operation==="update");
        assert.ok(profileUpdate,"should attempt the guarded update");
        assert.ok(profileUpdate.filters.some(f=>f.column==="stripe_subscription_id" && f.match==="sub_older"),
          "subscription lifecycle must require an exact subscription ID match, including when profile ID is null");
        assert.ok(!profileUpdate.filters.some(f=>f.or && f.or.includes("stripe_subscription_id.is.null")),
          "subscription events must never claim a profile without an already linked subscription");
        assert.ok(profileUpdate.filters.some(f=>f.column===(withMetadata?"id":"stripe_customer_id")),
          "must bind the user or customer as well as the subscription");
        if(withMetadata) assert.equal(writes.filter(w=>w.table==="account_addons"&&w.operation==="upsert").length,0,
          "stale subscription metadata must not overwrite an active tutor entitlement");
      }
    }
  } finally {
    if (oldKey===undefined) delete process.env[signingKeyName]; else process.env[signingKeyName]=oldKey;
    if (oldWebhook===undefined) delete process.env[eventKeyName]; else process.env[eventKeyName]=oldWebhook;
  }
});


test("standalone tutor lifecycle events cannot replace a newer addon by metadata",async()=>{
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const oldKey=process.env[signingKeyName], oldWebhook=process.env[eventKeyName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  try{
    for(const eventType of ["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"]){
      writes.length=0;
      subscriptionsRequested.length=0;
      chosenPrices=["price_tutor_fixture"];
      chosenSubscriptionStatus="active";
      chosenSubscriptionCustomer="cus_fixture";
      chosenSubscriptionOwner="fixture-user";
      events.push({id:"evt_stale_tutor_"+eventType,type:eventType,created:1791920000,
        data:{object:{id:"sub_older_tutor",status:"active",customer:"cus_fixture",
          metadata:{user_id:"fixture-user"},cancel_at_period_end:false,
          items:{data:[{price:{id:"price_tutor_fixture"}}]}}}});
      const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
      assert.equal(response.status,200);
      const addonWrites=writes.filter(w=>w.table==="account_addons");
      assert.equal(addonWrites.filter(w=>w.operation==="upsert").length,0,
        "metadata alone must never create or overwrite a tutor entitlement");
      assert.equal(addonWrites.filter(w=>w.operation==="update").length,1,
        "a linked tutor record may be updated without creating a new one");
      const update=addonWrites.find(w=>w.operation==="update");
      assert.ok(update.filters.some(f=>f.column==="stripe_subscription_id"&&f.match==="sub_older_tutor"),
        "tutor lifecycle must target only the currently linked subscription");
      assert.ok(update.filters.some(f=>f.column==="user_id"&&f.match==="fixture-user"));
      assert.equal(writes.filter(w=>w.table==="profiles").length,0,
        "standalone tutor events must not change a base plan");
    }
  }finally{
    if(oldKey===undefined)delete process.env[signingKeyName];else process.env[signingKeyName]=oldKey;
    if(oldWebhook===undefined)delete process.env[eventKeyName];else process.env[eventKeyName]=oldWebhook;
  }
});


test("webhook delivery remains retryable while another worker owns its event",async()=>{
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const oldKey=process.env[signingKeyName],oldWebhook=process.env[eventKeyName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  try {
    for(const scenario of [
      {existing:{event_id:"evt_claim",status:"processing",attempts:1,updated_at:new Date().toISOString()},conflict:false},
      {existing:null,conflict:true}
    ]){
      chosenWebhookClaim=scenario.existing;
      chosenWebhookInsertConflict=scenario.conflict;
      writes.length=0;subscriptionsRequested.length=0;
      events.push({id:"evt_claim",type:"checkout.session.completed",data:{object:{}}});
      const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
      assert.equal(response.status,503,"unprocessed concurrent delivery must request a retry");
      assert.equal(response.headers.get("Retry-After"),"60");
      assert.equal(subscriptionsRequested.length,0);
      assert.equal(writes.filter(x=>x.table==="profiles"||x.table==="account_addons").length,0);
    }
    chosenWebhookClaim={event_id:"evt_claim",status:"processed",attempts:1,updated_at:new Date().toISOString()};
    chosenWebhookInsertConflict=false;
    events.push({id:"evt_claim",type:"checkout.session.completed",data:{object:{}}});
    const complete=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
    assert.equal(complete.status,200,"only a completed event may be acknowledged as a duplicate");
    const stale=new Date(Date.now()-600000).toISOString();
    chosenWebhookClaim={event_id:"evt_claim",status:"failed",attempts:2,updated_at:stale};
    chosenWebhookClaimRows=0;
    writes.length=0;
    events.push({id:"evt_claim",type:"checkout.session.completed",data:{object:{}}});
    const lost=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
    assert.equal(lost.status,503,"a competing retry must not be acknowledged");
    const attempt=writes.find(x=>x.table==="stripe_webhook_events"&&x.value.status==="processing");
    assert.equal(attempt.options.count,"exact");
    for(const [column,match] of [["event_id","evt_claim"],["status","failed"],["attempts",2],["updated_at",stale]])
      assert.ok(attempt.filters.some(x=>x.column===column&&x.match===match),"CAS guard missing: "+column);
    assert.ok(!writes.some(x=>x.value.status==="processed"));

    chosenWebhookClaimRows=1;
    chosenWebhookCompletionRows=0;
    writes.length=0;
    events.push({id:"evt_claim",type:"checkout.session.completed",data:{object:{}}});
    const fenced=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
    assert.equal(fenced.status,500,"lost completion must not acknowledge the event");
    const completed=writes.find(x=>x.table==="stripe_webhook_events"&&x.value.status==="processed");
    assert.equal(completed.options.count,"exact");
    assert.ok(completed.filters.some(x=>x.column==="attempts"&&x.match===3));
    const failed=writes.find(x=>x.table==="stripe_webhook_events"&&x.value.status==="failed");
    assert.ok(failed.filters.some(x=>x.column==="attempts"&&x.match===3));
  } finally {
    chosenWebhookClaim=null;chosenWebhookInsertConflict=false;chosenWebhookClaimRows=1;chosenWebhookCompletionRows=1;
    if(oldKey===undefined)delete process.env[signingKeyName];else process.env[signingKeyName]=oldKey;
    if(oldWebhook===undefined)delete process.env[eventKeyName];else process.env[eventKeyName]=oldWebhook;
  }
});


test("Tutor Checkout verifies current Stripe identity and cannot replace another addon",async()=>{
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const nextPriceName=["STRIPE","AI","TUTOR","MONTH3PLUS","PRICE","ID"].join("_");
  const oldKey=process.env[signingKeyName];
  const oldWebhook=process.env[eventKeyName];
  const oldPrice=process.env[nextPriceName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  // Leave schedule integration for a dedicated signed Stripe Sandbox run.
  delete process.env[nextPriceName];
  try {
    const cases=[
      {prices:["price_tutor_fixture"],expected:200,kind:"insert"},
      {prices:["price_pro"],expected:500},
      {prices:["price_tutor_fixture","price_pro"],expected:500},
      {prices:["price_tutor_fixture","price_tutor_fixture"],expected:500},
      {prices:["price_tutor_fixture"],status:"canceled",expected:500},
      {prices:["price_tutor_fixture"],status:"incomplete",expected:500},
      {prices:["price_tutor_fixture"],customer:"cus_other",expected:500},
      {prices:["price_tutor_fixture"],owner:"different-user",expected:500},
      {prices:["price_tutor_fixture"],owner:null,expected:500},
      {prices:["price_tutor_fixture"],linked:"sub_newer",expected:500},
      {prices:["price_tutor_fixture"],linked:"sub_fixture",expected:200,kind:"update"},
      {prices:["price_tutor_fixture"],insertConflict:true,expected:500,kind:"insert"}
    ];
    for(const [i,scenario] of cases.entries()){
      writes.length=0;subscriptionsRequested.length=0;
      chosenPrices=scenario.prices;
      chosenSubscriptionStatus=scenario.status??"active";
      chosenSubscriptionCustomer=scenario.customer??"cus_fixture";
      chosenSubscriptionOwner=Object.hasOwn(scenario,"owner")?scenario.owner:"fixture-user";
      chosenExistingAddon=scenario.linked?{stripe_subscription_id:scenario.linked,stripe_schedule_id:null}:null;
      chosenAddonInsertConflict=Boolean(scenario.insertConflict);
      events.push({id:"evt_tutor_checkout_guard_"+i,type:"checkout.session.completed",
        data:{object:{metadata:{user_id:"fixture-user",addon_key:"ai_tutor"},
          payment_status:"paid",customer:"cus_fixture",subscription:"sub_fixture"}}});
      const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
      assert.equal(response.status,scenario.expected,JSON.stringify(scenario));
      assert.deepEqual(subscriptionsRequested,["sub_fixture"],"paid Tutor Checkout requires a live subscription lookup");
      const addonWrites=writes.filter(x=>x.table==="account_addons");
      assert.equal(addonWrites.filter(x=>x.operation==="upsert").length,0,"never upsert Tutor from Checkout metadata");
      assert.equal(addonWrites.length,scenario.kind?1:0,"reject invalid purchase before mutating Tutor entitlement");
      if(scenario.kind==="update"){
        const action=addonWrites[0];
        assert.equal(action.operation,"update");
        assert.equal(action.options.count,"exact");
        assert.ok(action.filters.some(x=>x.column==="stripe_subscription_id"&&x.match==="sub_fixture"));
      }
      if(scenario.kind==="insert")assert.equal(addonWrites[0].operation,"insert");
      if(scenario.kind)assert.equal(addonWrites[0].value.catalog_key,"ai_tutor",
        "all verified Tutor grants must map to the configured addon catalog");
      const webhookFinal=writes.filter(x=>x.table==="stripe_webhook_events"&&x.value?.status=== (scenario.expected===200?"processed":"failed"));
      assert.ok(webhookFinal.length>=1,"delivery status must be persisted");
    }
  } finally {
    chosenExistingAddon=null;chosenAddonInsertConflict=false;
    chosenPrices=[];chosenSubscriptionStatus="active";chosenSubscriptionCustomer="cus_fixture";chosenSubscriptionOwner="fixture-user";
    if(oldKey===undefined)delete process.env[signingKeyName];else process.env[signingKeyName]=oldKey;
    if(oldWebhook===undefined)delete process.env[eventKeyName];else process.env[eventKeyName]=oldWebhook;
    if(oldPrice===undefined)delete process.env[nextPriceName];else process.env[nextPriceName]=oldPrice;
  }
});


test("combined base subscriptions never overwrite a separately purchased Tutor",async()=>{
  const signingKeyName=["STRIPE","SECRET","KEY"].join("_");
  const eventKeyName=["STRIPE","WEBHOOK","SECRET"].join("_");
  const oldKey=process.env[signingKeyName],oldWebhook=process.env[eventKeyName];
  process.env[signingKeyName]="fixture_only";
  process.env[eventKeyName]="fixture_only";
  try{
    chosenBaseOwner={id:"fixture-user"};
    chosenProfileRows=1;
    for(const scenario of [
      {prior:null,conflict:true,expected:500,operation:"insert"},
      {prior:null,conflict:false,expected:200,operation:"insert"},
      {prior:{status:"active",cancel_at_period_end:false,stripe_subscription_id:"sub_fixture"},conflict:false,expected:200,operation:"update"}
    ]){
      chosenPrices=["price_pro","price_tutor_fixture"];
      chosenSubscriptionStatus="active";
      chosenSubscriptionCustomer="cus_fixture";
      chosenSubscriptionOwner="fixture-user";
      chosenExistingAddon=scenario.prior;
      chosenAddonInsertConflict=scenario.conflict;
      writes.length=0;
      events.push({id:"evt_combined_guard_"+scenario.expected+"_"+scenario.operation+"_"+scenario.conflict,
        type:"customer.subscription.updated",created:1791920000,
        data:{object:{id:"sub_fixture",customer:"cus_fixture",metadata:{user_id:"fixture-user"},
          status:"active",cancel_at_period_end:false,
          items:{data:[{price:{id:"price_pro"}},{price:{id:"price_tutor_fixture"}}]}}}});
      const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
      assert.equal(response.status,scenario.expected);
      const changes=writes.filter(x=>x.table==="account_addons");
      assert.equal(changes.length,1);
      assert.equal(changes[0].operation,scenario.operation);
      assert.equal(changes.filter(x=>x.operation==="upsert").length,0);
      if(scenario.operation==="update"){
        assert.equal(changes[0].options.count,"exact");
        assert.ok(changes[0].filters.some(x=>x.column==="stripe_subscription_id"&&x.match==="sub_fixture"));
      }
      if(scenario.conflict)assert.ok(writes.some(x=>x.table==="stripe_webhook_events"&&x.value.status==="failed"),
        "a conflicting Tutor order cannot be silently considered processed");
    }
  }finally{
    chosenBaseOwner=null;chosenExistingAddon=null;chosenAddonInsertConflict=false;
    chosenPrices=[];chosenSubscriptionStatus="active";chosenSubscriptionCustomer="cus_fixture";chosenSubscriptionOwner="fixture-user";
    if(oldKey===undefined)delete process.env[signingKeyName];else process.env[signingKeyName]=oldKey;
    if(oldWebhook===undefined)delete process.env[eventKeyName];else process.env[eventKeyName]=oldWebhook;
  }
});


test("Tutor scheduling preserves the purchased phase, existing schedules and cancellation",async()=>{
  const key=["STRIPE","SECRET","KEY"].join("_");
  const webhookKey=["STRIPE","WEBHOOK","SECRET"].join("_");
  const laterKey=["STRIPE","AI","TUTOR","MONTH3PLUS","PRICE","ID"].join("_");
  const originalKey=process.env[key], originalWebhook=process.env[webhookKey];
  const originalLater=process.env[laterKey];
  process.env[key]="fixture_only";process.env[webhookKey]="fixture_only";
  process.env[laterKey]="price_tutor_phase3_fixture";
  try {
    const cases=[
      {price:"price_tutor_fixture",schedule:null,cancel:false,linked:null,calls:2},
      {price:"price_tutor_phase3_fixture",schedule:null,cancel:false,linked:null,calls:0},
      {price:"price_tutor_fixture",schedule:null,cancel:true,linked:null,calls:0},
      {price:"price_tutor_fixture",schedule:"sched_existing",cancel:false,linked:null,calls:0},
      {price:"price_tutor_fixture",schedule:{id:"sched_expanded"},cancel:false,linked:null,calls:0},
      {price:"price_tutor_fixture",schedule:"sched_existing",cancel:false,linked:"sched_linked",calls:0},
      {price:"price_tutor_fixture",schedule:null,cancel:false,linked:"sched_linked",calls:0}
    ];
    for(const [i,scenario] of cases.entries()){
      chosenPrices=[scenario.price];chosenSubscriptionStatus="active";
      chosenSubscriptionCustomer="cus_fixture";chosenSubscriptionOwner="fixture-user";
      chosenSubscriptionSchedule=scenario.schedule;
      chosenSubscriptionCancel=scenario.cancel;
      chosenExistingAddon=scenario.linked?{stripe_subscription_id:"sub_fixture",stripe_schedule_id:scenario.linked}:null;
      tutorScheduleCalls.length=0;writes.length=0;
      events.push({id:"evt_tutor_schedule_guard_"+i,type:"checkout.session.completed",
        data:{object:{metadata:{user_id:"fixture-user",addon_key:"ai_tutor"},
          payment_status:"paid",customer:"cus_fixture",subscription:"sub_fixture"}}});
      const response=await POST(new Request("https://example.test/api/stripe/webhook",{method:"POST",body:"fixture"}));
      assert.equal(response.status,200,JSON.stringify(scenario));
      assert.equal(tutorScheduleCalls.length,scenario.calls,JSON.stringify(scenario));
      if(scenario.schedule){
        const id=typeof scenario.schedule==="string"?scenario.schedule:scenario.schedule.id;
        const saved=writes.find(x=>x.table==="account_addons"&&x.value?.stripe_schedule_id===id);
        assert.ok(saved,"the already-linked Stripe schedule must be persisted locally");
        if(saved.operation==="update")
          assert.ok(saved.filters.some(x=>x.column==="stripe_subscription_id"&&x.match==="sub_fixture"));
      }
      if(scenario.linked && !scenario.schedule){
        const update=writes.find(x=>x.table==="account_addons"&&x.operation==="update");
        assert.ok(update,"existing addon must be updated without creating schedule");
        assert.ok(!Object.hasOwn(update.value,"stripe_schedule_id"),
          "without a provider schedule, an existing local schedule must be retained");
      }
      if(scenario.calls){
        const [create,update]=tutorScheduleCalls;
        assert.equal(create.operation,"create");
        assert.equal(create.data.from_subscription,"sub_fixture");
        assert.ok(create.opts.idempotencyKey.includes("sub_fixture"));
        assert.equal(update.operation,"update");
        assert.equal(update.data.phases[0].items[0].price,"price_tutor_fixture");
        assert.equal(update.data.phases[1].items[0].price,"price_tutor_phase3_fixture");
        assert.ok(update.opts.idempotencyKey.includes("sub_fixture"));
        const assigned=writes.find(w=>w.table==="account_addons"&&w.value?.stripe_schedule_id==="sub_sched_fixture");
        assert.ok(assigned,"persist schedule only for the currently linked subscription");
        assert.ok(assigned.filters.some(x=>x.column==="stripe_subscription_id"&&x.match==="sub_fixture"));
      }
    }
  } finally {
    chosenSubscriptionSchedule=null;chosenSubscriptionCancel=false;chosenExistingAddon=null;
    chosenPrices=[];chosenSubscriptionStatus="active";chosenSubscriptionCustomer="cus_fixture";chosenSubscriptionOwner="fixture-user";
    if(originalKey===undefined)delete process.env[key];else process.env[key]=originalKey;
    if(originalWebhook===undefined)delete process.env[webhookKey];else process.env[webhookKey]=originalWebhook;
    if(originalLater===undefined)delete process.env[laterKey];else process.env[laterKey]=originalLater;
  }
});
