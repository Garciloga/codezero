import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {supportSession} from '../../../lib/support-session';
import {trustedWorkspaceMutation,isUuid} from '../../../lib/workspace-sandbox';
import {boundedForm} from '../../../lib/bounded-form';
import {parseAnnouncement} from '../../../lib/announcements';
import {consumeRateLimit} from '../../../lib/rate-limit';
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401});
 if(!(await consumeRateLimit('announcements:'+user.id,120,600)).allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,12000);}catch{return new Response(null,{status:413});}
 const action=String(f.get('action')??''),id=String(f.get('id')??''),db=await createServerSupabase();
 if(action==='read'||action==='dismiss'){
  if(!isUuid(id))return new Response(null,{status:400});
  const {error}=await db.from('announcement_receipts').upsert({announcement_id:id,user_id:user.id,...(action==='dismiss'?{dismissed:true}:{})},{onConflict:'announcement_id,user_id'});
  return Response.json({saved:!error},{status:error?403:200,headers:{'Cache-Control':'private, no-store'}});
 }
 try{await requireOwner(user.id);}catch{return new Response(null,{status:403});}
 if(action==='cancel'){
  if(!isUuid(id))return new Response(null,{status:400});
  const {data,error}=await db.from('platform_announcements').update({state:'canceled',updated_at:new Date().toISOString()}).eq('id',id).select('id').single();
  return Response.redirect(new URL('/admin/announcements?result='+(!error&&data?'saved':'failed'),req.url),303);
 }
 if(action!=='save'||(id&&!isUuid(id)))return new Response(null,{status:400});
 const value=parseAnnouncement(f);if(!value)return new Response('Datos de comunicado no válidos',{status:400});
 const row={...value,author_id:user.id,updated_at:new Date().toISOString()};
 const query=id?db.from('platform_announcements').update(row).eq('id',id):db.from('platform_announcements').insert(row);
 const {data,error}=await query.select('id').single();
 return Response.redirect(new URL('/admin/announcements?result='+(!error&&data?'saved':'failed'),req.url),303);
}
