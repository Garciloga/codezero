import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {candidateFromInput} from '../../../../../lib/nara/sales/connector-records';
import {ingestSalesCandidate,IngestConflict} from '../../../../../lib/nara/sales/ingest-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('crm-unified-import:'+staff.user.id,120,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let input:Record<string,unknown>;
 try{
  const raw=await req.text();
  if(Buffer.byteLength(raw,'utf8')>8000)return new Response(null,{status:413});
  input=JSON.parse(raw) as Record<string,unknown>;
  if(!input||Array.isArray(input)||typeof input!=='object')return new Response(null,{status:400});
 }catch{return new Response(null,{status:400});}
 const provider=input.provider;
 if(provider!=='apollo'&&provider!=='nara')return new Response(null,{status:400});
 const candidate=candidateFromInput(provider,input);
 if(!candidate)return new Response(null,{status:400});
 try{
  const r=await ingestSalesCandidate(staff.user.id,candidate);
  return NextResponse.json(r,{status:r.created?201:200,
   headers:{'Cache-Control':'private, no-store'}});
 }catch(error){
  const review=error instanceof IngestConflict&&error.code==='IDENTITY_REVIEW_REQUIRED';
  return NextResponse.json({error:review?'IDENTITY_REVIEW_REQUIRED':'IMPORT_UNAVAILABLE'},
   {status:review?409:503,headers:{'Cache-Control':'private, no-store'}});
 }
}
