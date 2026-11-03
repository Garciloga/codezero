import {positionSession,positionTreesEnabled} from '../../../../lib/prisma-evolution/position-server';
import {decodeSeasonWrite,seasonFailureStatus,seasonId} from '../../../../lib/prisma-evolution/narrative/http';
import {POSITION_TREE_KEYS} from '../../../../lib/prisma-evolution/position-trees';
import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import type {CareerPositionKey} from '../../../../lib/career-guidance';
export const dynamic='force-dynamic';
const position=(v:string|null):v is CareerPositionKey=>!!v&&(POSITION_TREE_KEYS as readonly string[]).includes(v);
function fail(error:unknown){const m=error instanceof Error?error.message:'';
 if(m==='INVALID_MONTH'||m==='ATTEMPT_POSITION_MISMATCH')return privateJson({error:'INVALID_REQUEST'},400);
 const r=seasonFailureStatus(m);return privateJson({error:r.error},r.status);}
export async function GET(req:Request){
 if(!positionTreesEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams,p=q.get('position'),id=q.get('id'),month=Number(q.get('month'));
 if([...q.keys()].some(k=>!['position','id','month'].includes(k))||!position(p)||!seasonId(id)||!Number.isInteger(month))return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await positionSession(p);if(!s)return privateJson({error:'NOT_FOUND'},404);
  if(!(await consumeRateLimit('prisma-position-read:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(await s.tree(id,month));
 }catch(error){return fail(error);}
}
export async function POST(req:Request){
 if(!positionTreesEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams,p=q.get('position');
 if([...q.keys()].some(k=>k!=='position')||!position(p))return privateJson({error:'INVALID_REQUEST'},400);
 let body:unknown;try{body=await req.json();}catch{return privateJson({error:'INVALID_REQUEST'},400);}
 const write=decodeSeasonWrite(body);if(!write||write.action==='explore')return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await positionSession(p);if(!s)return privateJson({error:'NOT_FOUND'},404);
  if(!(await consumeRateLimit('prisma-position-write:'+s.actorId,60,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  if(write.action==='start')return privateJson(await s.service.start({attemptId:write.id,actorId:s.actorId,role:write.role,experience:write.experience,comparisonAuthorized:false}),201);
  return privateJson(await s.service.decide(write.id,s.actorId,write.revision,write.command));
 }catch(error){return fail(error);}
}
