import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isOdUuid} from '../../../../../lib/talent/on-demand';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const enabled=()=>process.env.TALENT_ENABLED==='1'&&process.env.TALENT_ON_DEMAND_ENABLED==='1';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const clean=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
async function session(){
 const {data:{user},error}=await getServerUser();
 if(error||!user?.email_confirmed_at)return null;
 const admin=createAdminSupabase();
 const [profile,account]=await Promise.all([
  admin.from('profiles').select('status').eq('id',user.id).maybeSingle(),
  admin.from('talent_od_accounts').select('id,active').eq('owner_user_id',user.id).maybeSingle()
 ]);
 if(profile.error||profile.data?.status!=='active'||account.error||!account.data?.active)return null;
 return {user,admin,account:account.data};
}
function meetingUrl(value:unknown,platform:string){
 const raw=clean(value??'',600);
 if(raw===null)return null;
 if(!raw)return '';
 try{
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  const host=url.hostname.toLowerCase();
  if(platform==='google_meet'&&host!=='meet.google.com')return null;
  if(platform==='teams'&&!['teams.microsoft.com','teams.live.com'].includes(host))return null;
  if(platform==='zoom'&&host!=='zoom.us'&&!host.endsWith('.zoom.us'))return null;
  if(platform==='other'&&(!/^[a-z0-9.-]+$/i.test(host)||host==='localhost'||host.endsWith('.local')||
    /^\\d{1,3}(\\.\\d{1,3}){3}$/.test(host)))return null;
  return url.href;
 }catch{return null;}
}
export async function GET(){
 if(!enabled())return reply({code:'TALENT_ON_DEMAND_DISABLED'},404);
 const ctx=await session();if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 const requests=await ctx.admin.from('talent_od_requests').select('id')
  .eq('account_id',ctx.account.id).eq('requested_by',ctx.user.id).limit(100);
 if(requests.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 const ids=(requests.data??[]).map(r=>r.id);
 if(!ids.length)return reply({preferences:[]});
 const entries=await ctx.admin.from('talent_od_interview_preferences')
  .select('request_id,platform,meeting_url,time_zone,availability,interviewers,notes,updated_at')
  .eq('account_id',ctx.account.id).eq('requested_by',ctx.user.id).in('request_id',ids).limit(100);
 if(entries.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 return reply({preferences:entries.data??[]});
}
export async function POST(req:Request){
 if(!enabled())return reply({code:'TALENT_ON_DEMAND_DISABLED'},404);
 if(!isTrustedBrowserRequest(req))return reply({code:'FORBIDDEN_ORIGIN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'INVALID_MEDIA'},415);
 const ctx=await session();if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 const limit=await consumeRateLimit('talent_od_interview:'+ctx.user.id,20,3600).catch(()=>null);
 if(!limit)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!limit.allowed)return reply({code:'RATE_LIMITED'},429);
 if(Number(req.headers.get('content-length')||0)>5000)return reply({code:'INVALID_INPUT'},413);
 const text=await req.text();if(text.length>5000)return reply({code:'INVALID_INPUT'},413);
 let raw:Record<string,unknown>;
 try{raw=JSON.parse(text);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('INVALID');}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(Object.keys(raw).some(k=>!['requestId','platform','meetingUrl','timeZone','availability','interviewers','notes'].includes(k))||
  !isOdUuid(raw.requestId)||!['google_meet','teams','zoom','other'].includes(String(raw.platform)))
  return reply({code:'INVALID_INPUT'},400);
 const platform=String(raw.platform);
 const url=meetingUrl(raw.meetingUrl,platform),zone=clean(raw.timeZone,90),
  available=clean(raw.availability,1200),interviewers=clean(raw.interviewers,500),notes=clean(raw.notes??'',1500);
 if(url===null||!zone||!/^[-a-zA-Z0-9_+\\/]{3,90}$/.test(zone)||
  !available||available.length<10||!interviewers||interviewers.length<2||notes===null)
  return reply({code:'INVALID_INPUT'},400);
 const record=await ctx.admin.from('talent_od_requests').select('id,status')
  .eq('id',raw.requestId).eq('account_id',ctx.account.id).eq('requested_by',ctx.user.id)
  .in('status',['approved','in_progress','shortlist_ready']).maybeSingle();
 if(record.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(!record.data)return reply({code:'TALENT_FORBIDDEN'},403);
 const updated=await ctx.admin.from('talent_od_interview_preferences').upsert({
  request_id:record.data.id,account_id:ctx.account.id,requested_by:ctx.user.id,
  platform,meeting_url:url,time_zone:zone,availability:available,interviewers,notes,
  updated_at:new Date().toISOString()
 },{onConflict:'request_id'}).select('request_id').single();
 if(updated.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 return reply({ok:true,requestId:updated.data.request_id});
}
