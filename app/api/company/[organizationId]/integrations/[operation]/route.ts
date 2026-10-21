import {randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {boundedText} from '../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {integrationMember,integrationRuntime,integrationsEnabled,publishIntegrationEvent} from '../../../../../../lib/integration-server';

export const dynamic='force-dynamic';
export const maxDuration=30;
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
type Context={params:Promise<{organizationId:string,operation:string}>};
const json=(payload:unknown,status=200)=>Response.json(payload,{status,headers});
const ERRORS:Record<string,number>={FORBIDDEN:403,INVALID_INPUT:400,INVALID_CREDENTIAL_REF:400,LIMIT_REACHED:409};
const failure=(error:unknown)=>{const code=String((error as {code?:unknown})?.code??'');return Object.hasOwn(ERRORS,code)?json({error:code},ERRORS[code]):json({error:'UNAVAILABLE'},503);};
// Operaciones propias de Garciloga; el resto las atiende el contrato admin-http del Frente 7.
const LOCAL_POST=new Set(['secret','egress','test']);

async function audit(org:string,actor:string,operation:string){
 await createAdminSupabase().from('organization_audit_log').insert({organization_id:org,actor_id:actor,action:'integration_'+operation,metadata:{}});
}

async function handle(req:Request,{params}:Context){
 if(!integrationsEnabled())return json({error:'NOT_FOUND'},404);
 const {organizationId:org,operation}=await params;
 const member=await integrationMember(org);
 if(!member)return json({error:'FORBIDDEN'},403);
 const runtime=integrationRuntime(),actor=member.actor,post=req.method==='POST';
 const trustedOrigin=trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL);
 let rawBody='';
 if(post){
  if(!trustedOrigin)return json({error:'FORBIDDEN'},403);
  try{const rate=await consumeRateLimit(`company-integrations:${org}:${actor.userId}`,60,600);if(!rate.allowed)return json({error:'RATE_LIMITED'},429);}
  catch{return json({error:'UNAVAILABLE'},503);}
  try{rawBody=await boundedText(req,16384);}catch{return json({error:'INVALID_INPUT'},400);}
 }
 if(operation==='egress'&&!post){try{return json({hosts:await runtime.listEgressHosts(actor)});}catch(error){return failure(error);}}
 if(post&&LOCAL_POST.has(operation)){
  let body:Record<string,unknown>;
  try{const parsed=JSON.parse(rawBody||'{}');if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();body=parsed;}catch{return json({error:'INVALID_INPUT'},400);}
  try{
   let result:unknown;
   if(operation==='secret')result=await runtime.createSigningSecret(actor,String(body.ref??''));
   else if(operation==='egress')result=await runtime.setEgressHost(actor,String(body.hostname??''),body.allowed===true);
   else{
    if(!actor.permissions.includes('integrations:publish'))return json({error:'FORBIDDEN'},403);
    await publishIntegrationEvent({tenantId:org,type:'integration.test',id:'integration.test.'+randomUUID(),payload:{message:'Garciloga test event'}});
    result={ok:true};
   }
   await audit(org,member.session.user.id,operation);
   return json(result);
  }catch(error){return failure(error);}
 }
 const url=new URL(req.url),page=Number(url.searchParams.get('page')??1);
 const response=await runtime.adminHttp({method:req.method,operation,contentType:req.headers.get('content-type'),rawBody,
  params:{status:url.searchParams.get('status')??'all',page:Number.isInteger(page)?page:1,pageSize:25},
  // Contexto armado aquí con la membresía verificada; el contrato ignora cualquier actor del cuerpo.
  context:{actor},trustedOrigin});
 if(post&&response.status===200)await audit(org,member.session.user.id,operation);
 return new Response(response.body,{status:response.status,headers:{...response.headers,...headers}});
}
export const GET=handle;
export const POST=handle;
