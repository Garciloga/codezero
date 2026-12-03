/** Server-only dependency-injected QA checkout coordinator. No public route; caller owns authenticated actor and trusted store/Stripe instances. */
export function checkoutBoundary(e){return e?.CODEZERO_ENVIRONMENT==="sandbox"&&e.CODEZERO_WORKSPACE_SANDBOX==="1"&&e.CODEZERO_SANDBOX_PROJECT_REF==="lfbviwinvgcydgcpfezp"&&e.NEXT_PUBLIC_SUPABASE_URL==="https://lfbviwinvgcydgcpfezp.supabase.co"&&e.VERCEL_ENV!=="production"&&e.GARCILOGA_PRICING_V2_QA==="1"&&e.GARCILOGA_PRICING_V21_TEST_CHECKOUT==="1"&&/^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(e.STRIPE_TEST_SECRET_KEY??"")}
function validateOpenSession(s,lines,o,now){
 const l=lines?.data?.[0],m=s?.metadata;
 if(!s||s.livemode!==false||!/^cs_test_[A-Za-z0-9]+$/.test(s.id??"")||s.status!=="open"||s.payment_status!=="unpaid"||s.mode!=="subscription"||s.currency!=="mxn"||s.customer!==o.customerId||s.client_reference_id!==o.id||!Number.isSafeInteger(s.expires_at)||s.expires_at<=now||s.subscription!=null||s.invoice!=null||s.automatic_tax?.enabled!==true||s.adaptive_pricing?.enabled!==false||s.allow_promotion_codes!==false||s.amount_subtotal!==o.unitAmountCents*o.seats||m?.scope!=="garciloga_pricing_v2_1_test"||m.catalog_version!==o.catalogVersion||m.order_id!==o.id||m.organization_id!==o.organizationId||m.plan_key!==o.plan||m.no_entitlements==="true"||lines.has_more!==false||lines.data.length!==1||l.quantity!==o.seats||l.currency!=="mxn"||l.amount_subtotal!==s.amount_subtotal||l.price?.id!==o.priceId||l.price?.livemode!==false||l.price?.unit_amount!==o.unitAmountCents||l.price?.recurring?.interval!==o.interval)throw Error("QA_SESSION_READBACK_MISMATCH");
 if(typeof s.url!=="string"||!/^https:\/\/checkout\.stripe\.com\/(?:c\/pay|g\/pay)\/cs_test_[A-Za-z0-9]+(?:[?#].*)?$/.test(s.url)||s.url.split(/[?#]/)[0].split("/").pop()!==s.id)throw Error("QA_CHECKOUT_URL_INVALID");
 return s.id;
}
export async function startQaCheckout({env,stripe,store,actor,request,now}){
 const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!checkoutBoundary(env))throw Error("QA_CHECKOUT_DISABLED");
 // Origin fixed by dedicated QA configuration, never supplied by the HTTP client.
 const origin=env.GARCILOGA_PRICING_V21_QA_ORIGIN;
 if(typeof origin!=="string"||origin!==env.NEXT_PUBLIC_APP_URL||!/^https:\/\/(?:qa(?:-[a-z0-9-]+)?\.garciloga\.com|[a-z0-9-]+-qa[a-z0-9-]*\.vercel\.app)$/.test(origin))throw Error("QA_ORIGIN_INVALID");
 if(!actor||!uuid(actor.id)||!request||Object.keys(request).some(k=>!["organizationId","requestKey","plan","interval","seats","consentVersion"].includes(k))||!uuid(request.organizationId)||!uuid(request.requestKey)||!["essential","professional","360"].includes(request.plan)||!["month","year"].includes(request.interval)||!Number.isSafeInteger(request.seats)||request.seats<5||request.seats>999||request.consentVersion!=="qa-v21-test-only-2026-11-26"||!Number.isSafeInteger(now))throw Error("QA_REQUEST_INVALID");
 // reserve must run with authenticated actor context, canonical DB SKU, consent and unique customer binding.
 const o=await store.reserve({actorId:actor.id,...request});
 if(!o||!uuid(o.id)||o.actorId!==actor.id||o.organizationId!==request.organizationId||o.requestKey!==request.requestKey||o.plan!==request.plan||o.interval!==request.interval||o.seats!==request.seats||o.catalogVersion!=="2026-11-26-v2.1"||o.livemode!==false||o.grantsEntitlements!==false||o.consentVerified!==true||o.managerVerified!==true||o.internalOrganization!==false||o.legacyClear!==true||!["reserved","session_bound"].includes(o.status)||!/^cus_[A-Za-z0-9]+$/.test(o.customerId??"")||!/^price_[A-Za-z0-9]+$/.test(o.priceId??""))throw Error("QA_ORDER_NOT_ELIGIBLE");
 const amounts={essential:{month:5900,year:56640},professional:{month:9900,year:95040},"360":{month:14900,year:143040}},unit=amounts[o.plan][o.interval];
 if(o.unitAmountCents!==unit)throw Error("QA_CANONICAL_AMOUNT_MISMATCH");
 const lookup=`gc_360_v2_1_${o.plan}_mxn_${o.interval}`;
 const page=await stripe.prices.list({lookup_keys:[lookup],active:true,limit:2}),price=page?.data?.[0];
 if(page?.has_more!==false||page.data.length!==1||price?.id!==o.priceId||price.livemode!==false||price.active!==true||price.lookup_key!==lookup||price.currency!=="mxn"||price.unit_amount!==unit||price.type!=="recurring"||price.billing_scheme!=="per_unit"||price.recurring?.interval!==o.interval||price.recurring?.interval_count!==1||price.recurring?.usage_type!=="licensed"||price.tax_behavior!=="exclusive"||price.transform_quantity!=null||price.custom_unit_amount!=null||price.metadata?.scope!=="garciloga_pricing_v2_1_test"||price.metadata?.plan_key!==o.plan||price.metadata?.catalog_version!==o.catalogVersion||!/^prod_[A-Za-z0-9]+$/.test(price.product??""))throw Error("QA_PRICE_READBACK_MISMATCH");
 const product=await stripe.products.retrieve(price.product),customer=await stripe.customers.retrieve(o.customerId);
 if(product?.id!==price.product||product.livemode!==false||product.active!==true||product.deleted===true||product.tax_code!=="txcd_10103001"||product.metadata?.scope!=="garciloga_pricing_v2_1_test"||product.metadata?.product_key!==`gc_360_v2_1_${o.plan}`||product.metadata?.catalog_version!==o.catalogVersion||customer?.id!==o.customerId||customer.deleted===true||customer.livemode!==false||customer.metadata?.scope!=="garciloga_pricing_v2_1_test"||customer.metadata?.organization_id!==o.organizationId)throw Error("QA_PRODUCT_OR_CUSTOMER_MISMATCH");
 let sid=o.sessionId;
 if(o.status==="reserved"){
  if(sid!=null)throw Error("QA_UNEXPECTED_SESSION");
  const metadata={scope:"garciloga_pricing_v2_1_test",catalog_version:o.catalogVersion,order_id:o.id,organization_id:o.organizationId,plan_key:o.plan};
  const s=await stripe.checkout.sessions.create({mode:"subscription",customer:o.customerId,client_reference_id:o.id,line_items:[{price:o.priceId,quantity:o.seats}],metadata,subscription_data:{metadata},automatic_tax:{enabled:true},adaptive_pricing:{enabled:false},allow_promotion_codes:false,billing_address_collection:"required",customer_update:{address:"auto"},integration_identifier:"garciloga-v21-qa-mqtxrvkd",success_url:origin+"/teams/"+o.organizationId+"/cotizador-modular?pago=procesando",cancel_url:origin+"/teams/"+o.organizationId+"/cotizador-modular?pago=cancelado"},{idempotencyKey:"gc-v21-qa-"+o.requestKey});
  if(s?.livemode!==false||!/^cs_test_[A-Za-z0-9]+$/.test(s.id??""))throw Error("QA_SESSION_CREATE_MISMATCH");
  sid=s.id;
 }
 if(!/^cs_test_[A-Za-z0-9]+$/.test(sid??""))throw Error("QA_SESSION_ID_INVALID");
 const s=await stripe.checkout.sessions.retrieve(sid),lines=await stripe.checkout.sessions.listLineItems(sid,{limit:2});
 if(s?.id!==sid)throw Error("QA_SESSION_ID_MISMATCH");
 validateOpenSession(s,lines,o,now);
 // Never return a payment URL unless the session is durably bound, even on retry.
 const result=await store.bindSession({orderId:o.id,organizationId:o.organizationId,actorId:o.actorId,sessionId:sid,customerId:o.customerId,priceId:o.priceId,seats:o.seats,unitAmountCents:o.unitAmountCents});
 if(!["session_bound","already_bound"].includes(result))throw Error("QA_SESSION_BIND_FAILED");
 return {orderId:o.id,sessionId:sid,url:s.url,status:"session_bound",testOnly:true,grantsEntitlements:false,liveCharge:false};
}
