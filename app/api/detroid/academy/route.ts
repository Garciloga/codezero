import {personalPrismaLearning,prismaAcademyEnabled} from '../../../../lib/detroid/learning-server';
import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!prismaAcademyEnabled())return privateJson({error:'NOT_FOUND'},404);
 // Context and identity cannot be supplied by the caller.
 if([...new URL(req.url).searchParams].length)return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const data=await personalPrismaLearning({beforeRead:async actorId=>{
   const rate=await consumeRateLimit('prisma-academy:'+actorId,30,600);
   if(!rate.allowed)throw Error('RATE_LIMITED');
  }});
  return data?privateJson(data):privateJson({error:'UNAUTHENTICATED'},401);
 }catch(error){
  const code=error instanceof Error?error.message:'';
  if(code==='RATE_LIMITED')return privateJson({error:code},429);
  return ['NOT_FOUND','FORBIDDEN'].includes(code)?privateJson({error:'NOT_FOUND'},404):privateJson({error:'ACADEMY_UNAVAILABLE'},503);
 }
}
