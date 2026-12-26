import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateAmendmentCredit,amendmentCreditLine} from '../lib/p0/stripe-proration-discount.mjs';
const line=amount=>({amount,currency:'mxn',parent:{subscription_item_details:{proration:true}}});
const invoice={currency:'mxn',amount_due:12000,lines:{data:[line(-3000),line(15000)],has_more:false},automatic_tax:{enabled:false}};
const opts={currency:'mxn',percentOff:20,expectedSubscriptionId:'sub_valid1234'};
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('discount is calculated only on positive net proration, not the gross new price',()=>{
 const result=calculateAmendmentCredit(invoice,opts);
 assert.deepEqual(result,{grossCents:12000,creditCents:2400,amountDueCents:9600,percentOff:20,currency:'mxn'});
});
test('proration refuses unrelated invoice items, tax, negative net, oversized discounts and USD',()=>{
 for(const altered of [
  {...invoice,lines:{data:[...invoice.lines.data,{amount:5000,currency:'mxn'}],has_more:false}},
  {...invoice,automatic_tax:{enabled:true}},
  {...invoice,lines:{data:[line(-15000),line(1000)],has_more:false}},
  {...invoice,lines:{data:[line(1)],has_more:true}},
  {...invoice,amount_due:5000},
  {...invoice,currency:'usd'}
 ])assert.throws(()=>calculateAmendmentCredit(altered,opts));
 assert.throws(()=>calculateAmendmentCredit(invoice,{...opts,percentOff:85}));
});
test('credit is a single, negative invoice item with reservation metadata',()=>{
 const credit=amendmentCreditLine({
  reservationId:'11111111-1111-4111-8111-111111111111',
  creditCents:2400,currency:'mxn',productId:'prod_starter',purpose:'add_seats'
 });
 assert.equal(credit.price_data.unit_amount,-2400);
 assert.equal(credit.metadata.p0_adjustment_purpose,'add_seats');
 assert.equal(credit.quantity,1);
 assert.throws(()=>amendmentCreditLine({
  reservationId:'bad',creditCents:2400,currency:'mxn',productId:'prod_starter',purpose:'add_seats'
 }));
});
test('owner-only grants cannot leak between first purchase, added seats and upgrades',()=>{
 const eligibility=source('lib/p0/discount-eligibility-server.ts');
 assert.match(eligibility,/\.eq\('purpose',purpose\)/);
 const migration=source('supabase/migrations/20261030140000_p0_discount_proration.sql');
 assert.match(migration,/p0_discount_first_purchase_only/);
 assert.match(migration,/p0_discount_adjustment_capture/);
 assert.match(migration,/p0_discount_grant_create_purpose/);
 const owner=source('app/api/admin/p0-discounts/route.ts');
 assert.match(owner,/requireOwner\(user.id\)/);
 assert.match(owner,/p0_discount_grant_create_purpose/);
});
test('new credit changes are kill-switched independently from existing live checkout',()=>{
 const server=source('lib/p0/owner-amendment-server.ts');
 assert.match(server,/GARCILOGA_P0_DISCOUNT_PRORATION/);
 assert.match(server,/pending/i);
 const upgrade=source('app/api/p0/upgrade/route.ts');
 assert.match(upgrade,/paymentAuthorization!==true/);
 assert.match(upgrade,/pending_if_incomplete/);
 const seats=source('app/api/stripe/seats/route.ts');
 assert.match(seats,/purpose:'add_seats'/);
 assert.match(seats,/pending_if_incomplete/);
});
