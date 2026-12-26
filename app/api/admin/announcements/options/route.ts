import {createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/announcements-policy.mjs';
// Opciones del selector de audiencia: equipos de una empresa y búsqueda de personas. Solo propietario.
const headers={'Cache-Control':'private, no-store'};
export async function GET(req:Request){
 if(await supportSession())return new Response(null,{status:403,headers});
 const {data:{user}}=await (await createServerSupabase()).auth.getUser();
 if(!user)return new Response(null,{status:401,headers});
 try{await requireOwner(user.id);}catch{return new Response(null,{status:403,headers});}
 if(!(await consumeRateLimit('announcement-options:'+user.id,240,600)).allowed)return new Response(null,{status:429,headers});
 const url=new URL(req.url),org=url.searchParams.get('org'),kind=url.searchParams.get('kind');
 if(org&&!isUuid(org))return new Response(null,{status:400,headers});
 const admin=createAdminSupabase();
 if(kind==='teams'){
  if(!org)return Response.json({teams:[]},{headers});
  const [{data:teams},{data:members}]=await Promise.all([
   admin.from('organization_teams').select('id,name').eq('organization_id',org).order('name').limit(200),
   admin.from('organization_team_members').select('team_id').eq('organization_id',org).limit(5000)]);
  const n=new Map<string,number>();for(const m of members??[])n.set(m.team_id,(n.get(m.team_id)??0)+1);
  return Response.json({teams:(teams??[]).map(t=>({id:t.id,name:t.name,members:n.get(t.id)??0}))},{headers});
 }
 if(kind==='people'){
  const ids=(url.searchParams.get('ids')??'').split(',').filter(isUuid).slice(0,500);
  const q=(url.searchParams.get('q')??'').trim().slice(0,80).replace(/[\\%_,()]/g,'');
  if(!ids.length&&q.length<2)return Response.json({people:[]},{headers});
  let scope:string[]|null=null;
  if(org){const {data}=await admin.from('organization_memberships').select('user_id').eq('organization_id',org).eq('active',true).limit(5000);scope=(data??[]).map(m=>m.user_id);if(!scope.length)return Response.json({people:[]},{headers});}
  let query=admin.from('profiles').select('id,full_name,email').eq('status','active').is('deleted_at',null);
  if(ids.length)query=query.in('id',ids);else query=query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
  if(scope)query=query.in('id',scope);
  const {data,error}=await query.order('full_name').limit(ids.length?500:10);
  if(error)return new Response(null,{status:503,headers});
  return Response.json({people:(data??[]).map(p=>({id:p.id,name:p.full_name||p.email,email:p.email}))},{headers});
 }
 return new Response(null,{status:400,headers});
}
