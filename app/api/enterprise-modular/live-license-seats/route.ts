import {companyContext} from '../../../../lib/company-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
/** Only the firm's authenticated owner/admin can assign a paid, valid seat. */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return fail('UNTRUSTED_ORIGIN',403);
 const source=await req.text().catch(()=>null);
 if(!source||source.length>1024)return fail('INVALID_BODY',400);
 let data:unknown;
 try{data=JSON.parse(source);}catch{return fail('INVALID_BODY',400);}
 if(!data||typeof data!=='object'||Array.isArray(data))return fail('INVALID_BODY',400);
 const v=data as Record<string,unknown>;
 if(typeof v.organization_id!=='string'||!isUuid(v.organization_id)||
    typeof v.user_id!=='string'||!isUuid(v.user_id)||
    typeof v.entitlement_key!=='string'||!(/^[a-z][a-z0-9_]{1,62}$/).test(v.entitlement_key)||
    typeof v.assign!=='boolean')return fail('INVALID_REQUEST',400);
 const ctx=await companyContext(v.organization_id);
 if(!ctx||!ctx.manager)return fail('FORBIDDEN',403);
 try{
  const rate=await consumeRateLimit('enterprise-live-seat:'+ctx.user.id+':'+v.organization_id,20,3600);
  if(!rate.allowed)return fail('RATE_LIMIT',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 const {data:result,error}=await ctx.supabase.rpc('enterprise_live_assign_seat',{
  p_org:v.organization_id,p_user:v.user_id,p_entitlement:v.entitlement_key,p_assign:v.assign
 });
 if(error||!['assigned','unassigned'].includes(String(result)))return fail('LICENSE_SEAT_NOT_AVAILABLE',409);
 return Response.json({result},{headers:{'Cache-Control':'private, no-store'}});
}