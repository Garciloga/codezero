import {boundedJson} from '../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {accountNavigation} from '../../../../lib/organization-server';
import {roleTrainingSession} from '../../../../lib/role-training-server';
import {naraCareerEnabled,naraCareerReply} from '../../../../lib/nara-career/router';
import {naraCareerContext} from '../../../../lib/nara-career/context-server';
import {competencyProvenanceCopy} from '../../../../lib/localization/competency-provenance';
import {validLocale} from '../../../../lib/localization/shared';

const headers={'Cache-Control':'private, no-store'};
/** Read-only guidance. Messages are not stored; the reply performs no action. */
export async function POST(req:Request){
 if(!naraCareerEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const account=await accountNavigation();const session=await roleTrainingSession();
 if(!account||!session||session.user.id!==account.user.id)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('nara-career:'+session.user.id,40,600)).allowed)return new Response(null,{status:429,headers});
 let body:unknown;try{body=await boundedJson(req,4000);}catch{return new Response(null,{status:413,headers});}
 const b=body as {message?:unknown;locale?:unknown};
 if(typeof b?.message!=='string'||!b.message.trim()||b.message.length>500||!validLocale(b.locale))return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
 const names=competencyProvenanceCopy(b.locale).names;
 let ctx;try{ctx=await naraCareerContext(session,account.organization?.organization_id??null,account.organization?.role??null);}catch{return Response.json({error:'UNAVAILABLE'},{status:503,headers});}
 return Response.json(naraCareerReply(b.message,ctx,names),{headers});
}
