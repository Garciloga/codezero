import {attemptListCursor} from '../../../lib/detroid/attempt-list';
import {decodeComparisonSelection} from '../../../lib/detroid/private-comparison';
import {feedbackCursor} from '../../../lib/detroid/academic-feedback';
import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import {attemptId,decodeWrite,privateJson,failure} from '../../../lib/detroid/http';
import {FIRST_CHAPTER} from '../../../lib/detroid/campaign';
import {boundedJson} from '../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {validLocale} from '../../../lib/localization/shared';
import {presentJourney,presentDebrief,presentExploration,presentComparison} from '../../../lib/detroid/presentation-server';

export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!detroidEnabled())return privateJson({error:'NOT_FOUND'},404);
 try{
  const session=await personalDetroidSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  const params=new URL(req.url).searchParams,id=params.get('id'),view=params.get('view')??'resume',locale=params.get('locale')??'es';
  if(view==='comparison'){
   const keys=['view','locale','left','right','leftRevision','rightRevision'];
   if(!validLocale(locale)||[...params.keys()].some(key=>!keys.includes(key))||keys.some(key=>params.getAll(key).length>1)
    ||!['leftRevision','rightRevision'].every(key=>/^(0|[1-9][0-9]{0,15})$/.test(params.get(key)??'')))return privateJson({error:'INVALID_REQUEST'},400);
   const selection=decodeComparisonSelection({left:{id:params.get('left'),revision:Number(params.get('leftRevision'))},right:{id:params.get('right'),revision:Number(params.get('rightRevision'))}});
   if(!selection)return privateJson({error:'INVALID_REQUEST'},400);
   const rate=await consumeRateLimit('detroid-comparison:'+session.actor.id,30,600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
   return privateJson(presentComparison(await session.service.comparison(session.actor,selection),locale));
  }
  if(view==='attempts'){
   if(!validLocale(locale)||params.getAll('view').length!==1||params.getAll('locale').length>1||params.getAll('before').length>1||[...params.keys()].some(key=>!['view','locale','before'].includes(key))||params.has('before')&&!attemptListCursor(params.get('before')))return privateJson({error:'INVALID_REQUEST'},400);
   return privateJson(await session.service.attempts(session.actor,params.get('before')));
  }
  if(!attemptId(id)||!validLocale(locale)||params.getAll('id').length!==1||params.getAll('view').length>1||params.getAll('locale').length>1||[...params.keys()].some(key=>!(view==='feedback'?['id','view','locale','before']:['id','view','locale']).includes(key))||!['resume','journey','history','debrief','submission','feedback','lifecycle'].includes(view))return privateJson({error:'INVALID_REQUEST'},400);
  if(view==='feedback'&&(params.getAll('before').length>1||params.has('before')&&!feedbackCursor(params.get('before'))))return privateJson({error:'INVALID_REQUEST'},400);
  const {service,actor}=session;
  if(view==='journey')return privateJson(presentJourney(await service.journey(actor,id),locale));
  if(view==='debrief')return privateJson(presentDebrief(await service.debrief(actor,id),locale));
  if(view==='feedback')return privateJson(await service.feedback(actor,id,params.get('before')));
  if(view==='submission')return privateJson(await service.submission(actor,id));
  if(view==='lifecycle')return privateJson(await service.lifecycle(actor,id));
  return privateJson(await service[view as 'resume'|'history'](actor,id));
 }catch(error){return failure(error);}
}
export async function POST(req:Request){
 if(!detroidEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 const params=new URL(req.url).searchParams,locale=params.get('locale')??'es';
 if(!validLocale(locale)||params.getAll('locale').length>1||[...params.keys()].some(key=>key!=='locale'))return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const session=await personalDetroidSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  const rate=await consumeRateLimit('detroid:'+session.actor.id,60,600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
  let body:unknown;try{body=await boundedJson(req,32000);}catch(error){return privateJson({error:'INVALID_BODY'},error instanceof Error&&error.message==='BODY_TOO_LARGE'?413:400);}
  const input=decodeWrite(body);if(!input)return privateJson({error:'INVALID_REQUEST'},400);
  const {service,actor}=session;
  switch(input.action){
   case 'start':return privateJson(await service.start(actor,{id:input.id,company:input.company,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:FIRST_CHAPTER.version}),201);
   case 'submit':return privateJson(await service.submit(actor,input.id,input.revision,input.command));
   case 'rename':return privateJson(await service.rename(actor,input.id,input.revision,input.company));
   case 'submit_evidence':return privateJson(await service.submitEvidence(actor,input.id,input.revision,input.submission));
   case 'explore':return privateJson(presentExploration(await service.explore(actor,input.id,{forkSequence:input.forkSequence,commands:input.commands}),locale));
  }
 }catch(error){return failure(error);}
}
