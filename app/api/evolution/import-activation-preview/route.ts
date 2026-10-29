import 'server-only';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';
import {parseActivationReadiness} from '../../../../lib/future-modules/activation-readiness-contract';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(code:string,status:number)=>Response.json({error:code},{status,
 headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const enabled=()=>evolutionFeatureEnabled('F4')&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1'&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW==='1'&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_ACTIVATION_PREVIEW==='1';

/**
 * READ ONLY: inspect future activation *planning* prerequisites.
 * Cannot invite, queue, create Auth accounts, mutate memberships or assign
 * learning positions. The separate activation worker does not exist here.
 */
export async function GET(req:Request){
 if(!enabled())return fail('NOT_FOUND',404);
 let org:string|null,batch:string|null;
 try{
  const url=new URL(req.url);
  org=url.searchParams.get('organization_id');
  batch=url.searchParams.get('batch_id');
 }catch{return fail('INVALID_REQUEST',400);}
 if(!isUuid(org)||!isUuid(batch))return fail('INVALID_REQUEST',400);
 const session=await workspaceUser().catch(()=>null);
 if(!session)return fail('NOT_FOUND',404);
 const [{data:member,error:me},{data:organization,error:oe}]=await Promise.all([
  session.supabase.from('organization_memberships')
   .select('organization_id,user_id,active,role')
   .eq('organization_id',org).eq('user_id',session.user.id)
   .eq('active',true).maybeSingle(),
  session.supabase.from('organizations')
   .select('id,active').eq('id',org).eq('active',true).maybeSingle(),
 ]);
 if(me||oe)return fail('UNAVAILABLE',503);
 if(!member||!organization||member.organization_id!==org||
  member.user_id!==session.user.id||member.active!==true||
  organization.id!==org||organization.active!==true||
  !['owner','admin'].includes(member.role))return fail('NOT_FOUND',404);
 const limiter=await consumeRateLimit('evolution-activation-preview:'+session.user.id,10,300)
  .catch(()=>null);
 if(!limiter)return fail('UNAVAILABLE',503);
 if(!limiter.allowed)return fail('RATE_LIMITED',429);
 const {data,error}=await createAdminSupabase().rpc('evolution_import_activation_preview',{
  p_org:org,p_actor:session.user.id,p_batch:batch,
 });
 if(error)return fail(error.code==='42501'?'NOT_FOUND':'UNAVAILABLE',
  error.code==='42501'?404:503);
 const preview=parseActivationReadiness(data,batch);
 if(!preview)return fail('UNAVAILABLE',503);
 // The response includes aggregate totals and cohort-size >= 5 groups only.
 // No employee IDs, CSV rows, email addresses or action identifiers.
 return Response.json(preview,{headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
 }});
}
