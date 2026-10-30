import {workspaceUser} from '../../../../lib/workspace-server';
import {individualTeamMapEnabled,ownerShareOrganizations,ownerSetShare,validSeasonShareInput} from '../../../../lib/prisma-evolution/narrative/team-sharing-server';
import {privateJson} from '../../../../lib/detroid/http';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const dynamic='force-dynamic';
const ID=/^[A-Za-z0-9_-]{1,100}$/;
function failure(error:unknown){
 const code=error instanceof Error?error.message:'';
 if(code==='UNAUTHENTICATED')return privateJson({error:code},401);
 if(code==='NOT_FOUND'||code==='FORBIDDEN')return privateJson({error:'NOT_FOUND'},404);
 return privateJson({error:'SHARE_UNAVAILABLE'},503);
}
export async function GET(req:Request){
 if(!individualTeamMapEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams;
 if([...q.keys()].some(k=>k!=='attempt'||q.getAll(k).length!==1)||!ID.test(q.get('attempt')??''))
  return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await workspaceUser();
  if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-season-share-owner:'+s.user.id,40,600)).allowed)
   return privateJson({error:'RATE_LIMITED'},429);
  return privateJson({organizations:await ownerShareOrganizations(q.get('attempt')!)});
 }catch(e){return failure(e);}
}
export async function POST(req:Request){
 if(!individualTeamMapEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
  return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 let body:unknown;
 try{const raw=await req.text();if(raw.length>1024)return privateJson({error:'INVALID_REQUEST'},413);body=JSON.parse(raw);}
 catch{return privateJson({error:'INVALID_REQUEST'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return privateJson({error:'INVALID_REQUEST'},400);
 const b=body as Record<string,unknown>;
 if(Object.keys(b).length!==3||!Object.hasOwn(b,'organizationId')||
   !Object.hasOwn(b,'attemptId')||!Object.hasOwn(b,'enabled')||
   typeof b.organizationId!=='string'||typeof b.attemptId!=='string'||
   typeof b.enabled!=='boolean'||!validSeasonShareInput(b.organizationId,b.attemptId))
  return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await workspaceUser();
  if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-season-share-write:'+s.user.id,20,600)).allowed)
   return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(await ownerSetShare(b.organizationId,b.attemptId,b.enabled));
 }catch(e){return failure(e);}
}
