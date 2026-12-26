import {corporateManagementSession,prismaManagementEnabled} from '../../../../lib/detroid/enterprise/management-server';
import {decodeManagement,executeManagement} from '../../../../lib/detroid/enterprise/management';
import {decodeManagementRead,managementFailure} from '../../../../lib/detroid/enterprise/management-http';
import {privateJson} from '../../../../lib/detroid/http';
import {boundedJson} from '../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!prismaManagementEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=decodeManagementRead(new URL(req.url).searchParams);if(!q)return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await corporateManagementSession();if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-management-read:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(q.kind==='context'?await s.context(q.organizationId,q.teamId):await s.read(q.kind,q.organizationId!,q.resourceId!,q.version,q.teamId,q.participantId));
 }catch(error){return managementFailure(error);}
}
export async function POST(req:Request){
 if(!prismaManagementEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(new URL(req.url).search)return privateJson({error:'INVALID_REQUEST'},400);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 try{
  const s=await corporateManagementSession();if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-management-write:'+s.actorId,30,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  let body:unknown;try{body=await boundedJson(req,96000);}catch{return privateJson({error:'INVALID_BODY'},413);}
  const command=decodeManagement(body);if(!command)return privateJson({error:'INVALID_REQUEST'},400);
  return privateJson({receipt:await executeManagement(s,command)});
 }catch(error){return managementFailure(error);}
}
