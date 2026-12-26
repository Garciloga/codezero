import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {candidateFromInput} from '../../../../../lib/nara/sales/connector-records';
import {ingestSalesCandidate,IngestConflict} from '../../../../../lib/nara/sales/ingest-server';

export const runtime='nodejs';
/** Owner-only Nara research intake. Shares exactly the same identity RPC as Apollo.
 * Does not initiate messages, create Apollo accounts, or charge credits.
 */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('nara-sales-harkat-import:'+staff.user.id,60,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;
 try{form=await boundedForm(req,4000)}catch{return new Response(null,{status:413})}
 const field=(name:string)=>String(form.get(name)??'');
 const candidate=candidateFromInput('nara',{
  external_ref:'research:'+randomUUID(),company:field('company'),
  contact_name:field('contact_name'),email:field('email'),phone:field('phone')
 });
 if(!candidate)return NextResponse.redirect(new URL('/admin/nara-sales?import=invalid',req.url),303);
 try{
  const r=await ingestSalesCandidate(staff.user.id,candidate);
  const params=new URLSearchParams({view:'cuentas',archivo:r.archived?'archivadas':'activas',
   account:r.account_id,result:r.archived?'archived_match':r.created?'saved':'existing'});
  return NextResponse.redirect(new URL('/admin/crm?'+params.toString()+'#detalle',req.url),303);
 }catch(error){
  const status=error instanceof IngestConflict&&error.code==='IDENTITY_REVIEW_REQUIRED'?'conflict':'failed';
  return NextResponse.redirect(new URL('/admin/nara-sales?import='+status,req.url),303);
 }
}
