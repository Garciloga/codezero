import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {talentCoreEnabled} from '../../../../lib/talent-core';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {buildIcs,tokenHash,type FeedSession} from '../../../../lib/passport-connect';

/** RV-3 · EXP-ENT-08: feed ICS personal de solo lectura (sesiones inscritas). Revocable desde la agenda. */
export async function GET(_req:Request,{params}:{params:Promise<{token:string}>}){
 if(!workspaceEnabled()||!talentCoreEnabled())return new Response(null,{status:404});
 const raw=(await params).token.replace(/\.ics$/,'');
 if(!/^[a-f0-9]{64}$/.test(raw))return new Response(null,{status:404});
 const hash=tokenHash(raw),rate=await consumeRateLimit('calendar-feed:'+hash.slice(0,16),60,3600);if(!rate.allowed)return new Response(null,{status:429});
 const {data,error}=await createAdminSupabase().rpc('calendar_feed_sessions',{p_hash:hash});
 if(error)return new Response(null,{status:503});
 if(!data?.length){const exists=await createAdminSupabase().from('calendar_feeds').select('user_id').eq('token_hash',hash).maybeSingle();if(!exists.data)return new Response(null,{status:404});}
 const app=new URL('/',process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString();
 return new Response(buildIcs((data??[]) as FeedSession[],app),{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'private, max-age=300','X-Robots-Tag':'noindex'}});
}
