import {prismaSeasonSession,prismaSeasonsEnabled} from '../../../../lib/prisma-evolution/narrative/server';
import {decodeSeasonWrite,seasonFailureStatus,seasonId} from '../../../../lib/prisma-evolution/narrative/http';
import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
function fail(error:unknown){const r=seasonFailureStatus(error instanceof Error?error.message:'');return privateJson({error:r.error},r.status);}
export async function GET(req:Request){
 if(!prismaSeasonsEnabled())return privateJson({error:'NOT_FOUND'},404);
 const params=new URL(req.url).searchParams,id=params.get('id');
 const graph=params.get('view');
 if(graph==='list'&&[...params.keys()].every(k=>k==='view')){
  try{
   const s=await prismaSeasonSession();if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
   if(!(await consumeRateLimit('prisma-season-read:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
   return privateJson(await s.service.list(s.actorId));
  }catch(error){return fail(error);}
 }
 if([...params.keys()].some(k=>k!=='id'&&k!=='view')||!seasonId(id)||(graph!==null&&graph!=='graph'))return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await prismaSeasonSession();if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-season-read:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(graph?await s.service.graph(id,s.actorId):await s.service.view(id,s.actorId));
 }catch(error){return fail(error);}
}
export async function POST(req:Request){
 if(!prismaSeasonsEnabled())return privateJson({error:'NOT_FOUND'},404);
 let body:unknown;try{body=await req.json();}catch{return privateJson({error:'INVALID_REQUEST'},400);}
 const write=decodeSeasonWrite(body);if(!write)return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await prismaSeasonSession();if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-season-write:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  if(write.action==='start')return privateJson(await s.service.start({attemptId:write.id,actorId:s.actorId,role:write.role,experience:write.experience,comparisonAuthorized:write.comparisonAuthorized}),201);
  if(write.action==='explore')return privateJson(await s.service.explore(write.id,s.actorId,write.chapterKey,write.asRole,write.commands));
  return privateJson(await s.service.decide(write.id,s.actorId,write.revision,write.command));
 }catch(error){return fail(error);}
}
