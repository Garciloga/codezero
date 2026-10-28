import {personalDetroidSession,detroidEnabled} from '../../../../lib/detroid/server';
import {privateJson,failure} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!detroidEnabled())return privateJson({error:'NOT_FOUND'},404);
 if([...new URL(req.url).searchParams].length)return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const session=await personalDetroidSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-campaign:'+session.actor.id,30,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(await session.campaign());
 }catch(error){return failure(error);}
}
