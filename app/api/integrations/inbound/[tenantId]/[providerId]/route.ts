import {after} from 'next/server';
import {boundedText} from '../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {integrationRuntime,integrationsEnabled} from '../../../../../../lib/integration-server';

export const dynamic='force-dynamic';
export const maxDuration=30;
const headers={'Cache-Control':'no-store'};
const fail=(error:string,status:number)=>Response.json({error},{status,headers});
const STATUS:Record<string,number>={NOT_FOUND:404,INVALID_SIGNATURE:401,EXPIRED_SIGNATURE:401,INVALID_SECRET:404,INVALID_BODY:400,
 INVALID_EVENT_AGE:400,INVALID_INPUT:400,RATE_LIMITED:429,FORBIDDEN:404};

// Webhook entrante firmado (x-garciloga-signature: t=<epoch>,v1=<hmac>) con el secreto de ESA compañía en Vault.
export async function POST(req:Request,{params}:{params:Promise<{tenantId:string,providerId:string}>}){
 if(!integrationsEnabled())return fail('NOT_FOUND',404);
 const {tenantId,providerId}=await params;
 let rawBody:string;try{rawBody=await boundedText(req,65536);}catch{return fail('INVALID_BODY',413);}
 try{const rate=await consumeRateLimit(`integration-inbound:${tenantId}:${providerId}`,600,60);if(!rate.allowed)return fail('RATE_LIMITED',429);}
 catch{return fail('UNAVAILABLE',503);}
 try{
  const result=await integrationRuntime().consumeInbound({tenantId,providerId,rawBody,signature:req.headers.get('x-garciloga-signature')});
  if(result.accepted&&result.runIds.length)after(()=>integrationRuntime().runScheduledTick({signal:AbortSignal.timeout(20000)}).catch(()=>undefined));
  return Response.json({accepted:result.accepted,runs:result.runIds.length},{status:result.accepted?202:200,headers});
 }catch(error){
  const code=String((error as {code?:unknown})?.code??'');
  return Object.hasOwn(STATUS,code)?fail(code==='FORBIDDEN'||code==='INVALID_SECRET'?'NOT_FOUND':code,STATUS[code]):fail('UNAVAILABLE',503);
 }
}
