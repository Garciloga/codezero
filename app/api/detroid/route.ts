import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import {attemptId,decodeWrite,privateJson,failure} from '../../../lib/detroid/http';
import {FIRST_CHAPTER,playableCase} from '../../../lib/detroid/campaign';
import {boundedJson} from '../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {validLocale} from '../../../lib/localization/shared';
import {presentJourney} from '../../../lib/detroid/presentation-server';

export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!detroidEnabled())return privateJson({error:'NOT_FOUND'},404);
 try{
  const session=await personalDetroidSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  const params=new URL(req.url).searchParams,id=params.get('id'),view=params.get('view')??'resume',locale=params.get('locale')??'es';
  if(!attemptId(id)||!validLocale(locale)||params.getAll('id').length!==1||params.getAll('view').length>1||params.getAll('locale').length>1||[...params.keys()].some(key=>!['id','view','locale'].includes(key))||!['resume','journey','history','debrief'].includes(view))return privateJson({error:'INVALID_REQUEST'},400);
  const {service,actor}=session;
  if(view==='journey')return privateJson(presentJourney(await session.journeyWithReview(id),locale));
  return privateJson(await service[view as 'resume'|'history'|'debrief'](actor,id));
 }catch(error){return failure(error);}
}
export async function POST(req:Request){
 if(!detroidEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 try{
  const session=await personalDetroidSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  const rate=await consumeRateLimit('detroid:'+session.actor.id,60,600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
  let body:unknown;try{body=await boundedJson(req,32000);}catch(error){return privateJson({error:'INVALID_BODY'},error instanceof Error&&error.message==='BODY_TOO_LARGE'?413:400);}
  const input=decodeWrite(body);if(!input)return privateJson({error:'INVALID_REQUEST'},400);
  const {service,actor}=session;
  switch(input.action){
   case 'start':{
    // Only the server registry decides which case and version start; unknown ids are rejected.
    const scenario=input.scenario===undefined?FIRST_CHAPTER:playableCase(input.scenario);if(!scenario)return privateJson({error:'INVALID_REQUEST'},400);
    return privateJson(await service.start(actor,{id:input.id,company:input.company,organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version}),201);
   }
   case 'submit':return privateJson(await service.submit(actor,input.id,input.revision,input.command));
   case 'rename':return privateJson(await service.rename(actor,input.id,input.revision,input.company));
   case 'request_review':return privateJson(await session.requestReview(input.id,input.revision,input.closing));
   case 'explore':return privateJson(await service.explore(actor,input.id,{forkSequence:input.forkSequence,commands:input.commands}));
  }
 }catch(error){return failure(error);}
}
