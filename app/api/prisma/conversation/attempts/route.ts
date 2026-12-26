import {boundedJson} from '../../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {supportSession} from '../../../../../lib/support-session';
import {personalDetroidSession} from '../../../../../lib/detroid/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {conversationEnabled,conversationView} from '../../../../../lib/prisma-conversation/model';
import {findConversation} from '../../../../../lib/prisma-conversation/catalog';
import {attemptSummary,conversationSaveEnabled,decodeAttemptRequest} from '../../../../../lib/prisma-conversation/attempts';
import type {Command} from '../../../../../lib/detroid/engine';

const headers={'Cache-Control':'private, no-store'};
const KEYS=['requestId','node','choice','reason','confidence','assistance'];
const enabled=()=>conversationEnabled()&&conversationSaveEnabled();
const known=(m:unknown)=>['NOT_FOUND','STALE_REVISION','ATTEMPT_FINISHED','HISTORY_REWRITE','TOO_MANY_ATTEMPTS','FORBIDDEN'].find(k=>String(m??'').includes(k))??'UNAVAILABLE';

/** Own attempts only, read with the user's session (RLS: owner-only policy). */
export async function GET(){
 if(!enabled())return new Response(null,{status:404,headers});
 const session=await personalDetroidSession();if(!session)return new Response(null,{status:401,headers});
 const {data,error}=await (await createServerSupabase()).from('prisma_conversation_attempts')
  .select('id,conversation_id,conversation_version,difficulty,commands,finished,metrics,positive,negative,revision,updated_at')
  .eq('user_id',session.actor.id).order('updated_at',{ascending:false}).limit(30);
 if(error)return Response.json({error:'UNAVAILABLE'},{status:503,headers});
 return Response.json({attempts:data??[]},{headers});
}
/** Save replays the commands server-side and stores only engine-derived results; delete removes the owner's attempt. */
export async function POST(req:Request){
 if(!enabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await personalDetroidSession();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('prisma-conversation-save:'+session.actor.id,60,600)).allowed)return new Response(null,{status:429,headers});
 let body:unknown;try{body=await boundedJson(req,64000);}catch{return new Response(null,{status:413,headers});}
 const r=decodeAttemptRequest(body);if(!r)return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
 const db=createAdminSupabase();
 if(r.action==='delete'){const {error}=await db.rpc('delete_conversation_attempt',{p_actor:session.actor.id,p_id:r.attemptId});return error?Response.json({error:known(error.message)},{status:409,headers}):Response.json({ok:true},{headers});}
 const conversation=findConversation(r.conversation);
 if(!conversation||!r.commands.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===KEYS.length&&KEYS.every(k=>Object.hasOwn(c,k))))return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
 let summary;try{summary=attemptSummary(conversationView(conversation,r.commands as Command[],'es',r.difficulty));}catch{return Response.json({error:'INVALID_REQUEST'},{status:400,headers});}
 const {data,error}=await db.rpc('save_conversation_attempt',{p_actor:session.actor.id,p_id:r.attemptId,p_expected_revision:r.revision,p_conversation:conversation.id,p_version:conversation.version,
  p_difficulty:r.difficulty,p_commands:r.commands,p_finished:summary.finished,p_metrics:summary.metrics,p_positive:summary.positive,p_negative:summary.negative});
 if(error)return Response.json({error:known(error.message)},{status:409,headers});
 return Response.json(data,{headers});
}
