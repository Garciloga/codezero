import {financeSession} from '../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {syncRange} from '../../../../../lib/stripe-reconciliation';
import {syncStripeBalance} from '../../../../../lib/stripe-reconciliation-server';
import {syncStripeTaxDocuments} from '../../../../../lib/stripe-tax-ledger-server';
export const maxDuration=120;
/** Read-only import from Stripe; it never creates charges, refunds or payouts. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const s=await financeSession('finance.write');if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('finance-stripe-sync:'+s.user.id,6,3600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,2000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const page=new URL('/internal/finance/stripe',req.url);
 try{
  const {start,end}=syncRange(String(form.get('from')??''),String(form.get('to')??''));
  const r=await syncStripeBalance(s.user.id,start,end,undefined,s.admin);
  // Fiscal reconciliation: stored tax snapshots that differ from Stripe are replaced by Stripe's values.
  const t=r.state==='busy'?null:await syncStripeTaxDocuments(start,end,undefined,s.admin);
  page.searchParams.set('sync',t&&t.state==='partial'?'partial':r.state);
 }catch(e){page.searchParams.set('error',e instanceof Error&&e.message==='INVALID_RANGE'?'INVALID_RANGE':'SYNC_FAILED');}
 return Response.redirect(page,303);
}
