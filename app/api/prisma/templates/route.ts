import {boundedJson} from '../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {prismaManagementEnabled} from '../../../../lib/detroid/enterprise/management-server';
import {orgTemplatesEnabled} from '../../../../lib/evolution/scenario-studio';

const headers={'Cache-Control':'private, no-store'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,ID=/^[A-Za-z0-9_-]{1,100}$/;
const known=(m:unknown)=>['FORBIDDEN','NOT_FOUND','NOT_PUBLISHED','ALREADY_PROMOTED'].find(k=>String(m??'').includes(k))??'UNAVAILABLE';
/** Promote an own published editorial version to an organization template, or retire one. SQL re-checks publish permission. */
export async function POST(req:Request){
 if(!orgTemplatesEnabled()||!prismaManagementEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('prisma-templates:'+session.user.id,20,600)).allowed)return new Response(null,{status:429,headers});
 let b:Record<string,unknown>;try{b=(await boundedJson(req,2000)) as Record<string,unknown>;}catch{return new Response(null,{status:413,headers});}
 const version=Number(b?.version);
 if(!Number.isInteger(version)||version<1||version>100)return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
 const db=createAdminSupabase();
 if(b.action==='promote'&&typeof b.organizationId==='string'&&UUID.test(b.organizationId)&&typeof b.scenarioId==='string'&&ID.test(b.scenarioId)){
  const {data,error}=await db.rpc('promote_prisma_template',{p_actor:session.user.id,p_org:b.organizationId,p_scenario:b.scenarioId,p_version:version});
  return error?Response.json({error:known(error.message)},{status:409,headers}):Response.json({template:data},{headers});
 }
 if(b.action==='retire'&&typeof b.templateId==='string'&&ID.test(b.templateId)){
  const {error}=await db.rpc('retire_prisma_template',{p_actor:session.user.id,p_template:b.templateId,p_version:version});
  return error?Response.json({error:known(error.message)},{status:409,headers}):Response.json({ok:true},{headers});
 }
 return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
}
