import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {billingInAppNotice} from "../lib/garciloga4-renewal-notices.ts";
const paid={planName:"pro",subscriptionId:"sub_Synthetic",
  billingStatus:"active",paidAccessUntil:"2026-11-20T00:00:00.000Z",cancelAtPeriodEnd:false};
const at=Date.parse("2026-11-16T00:00:00.000Z");
const identity=s=>s;
const dictionaries=Object.fromEntries(["en","pt","fr"].map(locale=>[locale,JSON.parse(readFileSync(new URL("../lib/localization/"+locale+"-client-extension.json",import.meta.url),"utf8"))]));
test("bill reminders are in app only and idempotent",()=>{
 const notice=billingInAppNotice(paid,at,identity);
 assert.equal(notice?.kind,"renewal_upcoming");
 assert.equal(notice.href,"/profile");
 assert.deepEqual(notice,billingInAppNotice(paid,at,identity));
 assert.equal(billingInAppNotice(paid,at-8*86400000,identity),null);
});
test("retry notice does not erase paid period or send mail",()=>{
 const n=billingInAppNotice({...paid,billingStatus:"past_due"},at,s=>dictionaries.en[s]);
 assert.equal(n?.kind,"payment_retry");
 assert.ok(!JSON.stringify(n).includes("@"));
 assert.equal(billingInAppNotice({...paid,billingStatus:"unpaid"},at,s=>dictionaries.pt[s])?.kind,"payment_retry");
});
test("scheduled cancellation, expiry and no-premium accounts",()=>{
 assert.equal(billingInAppNotice({...paid,cancelAtPeriodEnd:true},at,s=>dictionaries.fr[s])?.kind,"cancellation_scheduled");
 assert.equal(billingInAppNotice(paid,Date.parse(paid.paidAccessUntil),identity)?.kind,"period_expired");
 assert.equal(billingInAppNotice({...paid,planName:"free"},at,identity),null);
 assert.equal(billingInAppNotice({...paid,subscriptionId:null},at,identity),null);
 assert.equal(billingInAppNotice({...paid,paidAccessUntil:"bad"},at,identity),null);
});
test("four locales have independent copy and stable locale-independent IDs",()=>{
 const locales=["es","en","pt","fr"];
 const rows=locales.map(locale=>billingInAppNotice(paid,at,locale==="es"?identity:s=>dictionaries[locale][s]));
 assert.equal(new Set(rows.map(x=>x.title)).size,4);
 assert.equal(new Set(rows.map(x=>x.id)).size,1);
});
