/** Pure QA financial preflight. No Stripe calls, no writes, no entitlements. */
export function buildTestPriceManifest(catalog){
 if(catalog.version!=="2026-11-26-v2.1"||catalog.currency!=="MXN"||catalog.checkoutEnabled!==false||catalog.grantsEntitlements!==false)throw Error("INVALID_CATALOG_VERSION");
 const keys=["essential","professional","360"];
 const out=[];
 for(const key of keys){
  const p=catalog.plans.find(x=>x.key===key);
  if(!p||p.customQuote||p.minSeats!==5||!Number.isSafeInteger(p.annualMonthlyCents)||p.annualMonthlyCents<=0||p.annualMonthlyCents*5!==p.monthlyCents*4)throw Error("INVALID_PLAN_PRICE");
  for(const interval of ["month","year"]){
   const lookupKey=`gc_360_v2_1_${key}_mxn_${interval}`;
   out.push({catalogVersion:catalog.version,plan:key,currency:"mxn",interval,unitAmountCents:interval==="year"?p.annualMonthlyCents*12:p.monthlyCents,minSeats:p.minSeats,lookupKey,productKey:`gc_360_v2_1_${key}`,taxBehavior:"exclusive",livemode:false,canPurchase:false});
  }
 }
 return out;
}

export function qaFinancialBoundary(env){
 if(!env||env.CODEZERO_ENVIRONMENT!=="sandbox"||env.CODEZERO_WORKSPACE_SANDBOX!=="1"||env.CODEZERO_SANDBOX_PROJECT_REF!=="lfbviwinvgcydgcpfezp"||env.VERCEL_ENV==="production"||env.NEXT_PUBLIC_SUPABASE_URL!=="https://lfbviwinvgcydgcpfezp.supabase.co"||env.GARCILOGA_PRICING_V2_QA!=="1")return false;
 return typeof env.STRIPE_TEST_SECRET_KEY==="string"&&/^sk_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY);
}

export function verifyTestPrice(expected,price,product){
 const reasons=[];
 if(!expected||!price||!product)return {ok:false,reasons:["MISSING_PRICE_OR_PRODUCT"]};
 const productId=typeof price.product==="string"?price.product:price.product?.id;
 const same=price.active===true&&price.livemode===false&&product.active===true&&product.livemode===false&&productId===product.id&&typeof price.id==="string"&&price.id.startsWith("price_")&&typeof product.id==="string"&&product.id.startsWith("prod_");
 if(!same)reasons.push("MODE_STATUS_OR_PRODUCT_MISMATCH");
 if(price.lookup_key!==expected.lookupKey||price.currency!==expected.currency||price.unit_amount!==expected.unitAmountCents||price.type!=="recurring"||price.billing_scheme!=="per_unit"||price.recurring?.interval!==expected.interval||price.recurring?.interval_count!==1||price.recurring?.usage_type!=="licensed"||price.tax_behavior!==expected.taxBehavior||price.transform_quantity!=null||price.custom_unit_amount!=null)reasons.push("PRICE_BINDING_MISMATCH");
 if(price.metadata?.catalog_version!==expected.catalogVersion||price.metadata?.plan_key!==expected.plan||price.metadata?.scope!=="garciloga_pricing_v2_1_test"||product.metadata?.scope!=="garciloga_pricing_v2_1_test"||product.metadata?.product_key!==expected.productKey||product.metadata?.catalog_version!==expected.catalogVersion)reasons.push("METADATA_MISMATCH");
 return {ok:reasons.length===0,reasons};
}

export function verifyManifestReadback(manifest,bindings){
 if(!Array.isArray(manifest)||manifest.length!==6||new Set(manifest.map(x=>x.lookupKey)).size!==6||!Array.isArray(bindings))return {ok:false,verified:0,canPurchase:false,errors:["MANIFEST_INVALID"]};
 const errors=[];let verified=0;const seenIds=new Set();
 for(const expected of manifest){
  const matches=bindings.filter(b=>b?.price?.lookup_key===expected.lookupKey);
  if(matches.length!==1){errors.push(`${expected.lookupKey}:MISSING_OR_DUPLICATE`);continue;}
  const result=verifyTestPrice(expected,matches[0].price,matches[0].product);
  if(seenIds.has(matches[0].price.id))errors.push(`${expected.lookupKey}:DUPLICATE_PRICE_ID`);
  seenIds.add(matches[0].price.id);
  if(result.ok)verified++;else errors.push(...result.reasons.map(r=>`${expected.lookupKey}:${r}`));
 }
 if(bindings.length!==6)errors.push("UNEXPECTED_BINDINGS");
 return {ok:errors.length===0&&verified===6,verified,canPurchase:false,errors};
}

export function validateQaOrder(manifest,request,evidence){
 if(!request||typeof request!=="object"||!evidence||typeof evidence!=="object")throw Error("INVALID_REQUEST");
 if(request.catalogVersion!=="2026-11-26-v2.1"||request.currency!=="mxn"||request.modules?.length||request.discountPercent!=null||request.amountCents!=null)throw Error("UNSUPPORTED_OR_CLIENT_PRICE");
 const sku=manifest.find(m=>m.plan===request.plan&&m.interval===request.interval);
 if(!sku)throw Error("PLAN_NOT_SELF_SERVICE");
 if(!Number.isSafeInteger(request.seats)||request.seats<sku.minSeats||request.seats>999)throw Error("SEATS_REQUIRE_CUSTOM_QUOTE");
 if(evidence.qaBoundary!==true||evidence.managerVerified!==true||evidence.internalOrganization!==false||evidence.noExistingSubscriptionOrContract!==true||evidence.readbackVerified!==true)throw Error("FINANCIAL_PREFLIGHT_INCOMPLETE");
 const total=sku.unitAmountCents*request.seats;
 if(!Number.isSafeInteger(total))throw Error("AMOUNT_OVERFLOW");
 return {sku,quantity:request.seats,baseIntervalCents:total,taxPending:true,canPurchase:false,grantsEntitlements:false,status:"qa_preflight_only"};
}
