import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {eligibleDiscount} from '../../../../lib/p0/discount-eligibility-server';
import {quoteDiscount} from '../../../../lib/p0/discount-quote.mjs';
import {monthlyAmount,parseBillingCurrency} from '../../../../lib/billing-currency';
import {validSeatQuantity} from '../../../../lib/seat-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';

const error=(code:string,status:number)=>NextResponse.json({error:code},{status,headers:{'Cache-Control':'no-store'}});
/** Read-only preview. NO Stripe call, coupon exposure, redemption or checkout side-effects.
 * Never use this endpoint as purchase authorization; checkout needs its own atomic grant claim.
 * Amounts come from the server price table; the public price is never modified.
 */
export async function GET(req:Request){
 const sandbox=workspaceSandboxEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_PREVIEW==='1';
 const live=workspaceProductionEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1'&&
   process.env.GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT==='1'&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_');
 if(!sandbox&&!live)return error('NOT_FOUND',404);
 const params=new URL(req.url).searchParams;
 const plan=params.get('plan');
 if(plan!=='starter'&&plan!=='pro')return error('INVALID_PLAN',400);
 const seatsParam=params.get('seats');
 const seats=seatsParam===null?1:Number(seatsParam);
 if(!Number.isSafeInteger(seats)||(seats!==1&&!validSeatQuantity(seats)))return error('INVALID_SEAT_QUANTITY',400);
 const currency=parseBillingCurrency(params.get('currency')??'mxn');
 if(!currency)return error('INVALID_CURRENCY',400);
 if(live&&currency!=='mxn')return error('DISCOUNTS_MXN_ONLY',409);
 const supabase=await createServerSupabase();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return error('UNAUTHENTICATED',401);
 const rate=await consumeRateLimit('p0-discount-preview:'+user.id,20,300);
 if(!rate.allowed)return error('RATE_LIMITED',429);
 const result=await eligibleDiscount(createAdminSupabase(),supabase,user.id,plan);
 if(!result.ok)return error(result.error,result.status);
 const selected=result.discount;
 const quote=quoteDiscount(monthlyAmount(plan,currency)*seats,selected?.percentOff);
 return NextResponse.json({plan,currency,seats,interval:'month',eligible:Boolean(selected),percentOff:selected?.percentOff??null,scope:selected?.scope??null,
  subtotalCents:quote.subtotalCents,discountCents:quote.discountCents,totalCents:quote.totalCents,
  stacking:false,subjectToCheckoutValidation:true,appliesTo:'first_invoice_only',estimateOnly:true},{
  headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'}
 });
}
