import {boundedJson} from '../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {personalDetroidSession} from '../../../../lib/detroid/server';
import {conversationEnabled,conversationView,type ConvLocale,type Difficulty} from '../../../../lib/prisma-conversation/model';
import {findConversation} from '../../../../lib/prisma-conversation/catalog';
import type {Command} from '../../../../lib/detroid/engine';

const headers={'Cache-Control':'private, no-store'};
const KEYS=['requestId','node','choice','reason','confidence','assistance'];
/**
 * Stateless practice turn: the client sends the commands it holds; the server replays them
 * through the canonical engine and returns a spoiler-safe view. Nothing is persisted and no
 * evidence is created, so a forged command list can only change the caller's own practice view.
 */
export async function POST(req:Request){
 if(!conversationEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await personalDetroidSession();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('prisma-conversation:'+session.actor.id,120,600)).allowed)return new Response(null,{status:429,headers});
 let body:unknown;try{body=await boundedJson(req,64000);}catch{return new Response(null,{status:413,headers});}
 const b=body as {conversation?:unknown;locale?:unknown;difficulty?:unknown;commands?:unknown};
 const conversation=findConversation(b?.conversation);
 if(!conversation||!Array.isArray(b.commands)||b.commands.length>conversation.turns.length||
  !b.commands.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===KEYS.length&&KEYS.every(k=>Object.hasOwn(c,k))))
  return Response.json({error:'INVALID_REQUEST'},{status:400,headers});
 try{return Response.json(conversationView(conversation,b.commands as Command[],b.locale as ConvLocale,b.difficulty as Difficulty),{headers});}
 catch(error){return Response.json({error:error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'INVALID_REQUEST'},{status:400,headers});}
}
