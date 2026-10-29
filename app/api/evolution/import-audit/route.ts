import 'server-only';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const fail=(error:string,status:number)=>Response.json({error},{
 status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},
});
const enabled=()=>evolutionFeatureEnabled('F4')&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1';
const actions=new Set(['prepare','approve','reject','void','stage','rollback']);

type HistoryEvent={
 action:string;revision:number;actorId:string;recordedAt:string;
};
/** This read-only endpoint never exposes emails, raw CSV, fingerprint
 * preimages, actionId/idempotency keys or canonical row content. */
export async function GET(req:Request){
 if(!enabled())return fail('NOT_FOUND',404);
 let org:string|null,batch:string|null;
 try{
  const u=new URL(req.url);
  org=u.searchParams.get('organization_id');
  batch=u.searchParams.get('batch_id');
 }catch{return fail('INVALID_REQUEST',400);}
 if(!isUuid(org)||!isUuid(batch))return fail('INVALID_REQUEST',400);
 const session=await workspaceUser().catch(()=>null);
 if(!session)return fail('NOT_FOUND',404);
 const [{data:membership,error:me},{data:organization,error:oe}]=await Promise.all([
  session.supabase.from('organization_memberships')
    .select('user_id,organization_id,active,role')
    .eq('organization_id',org).eq('user_id',session.user.id)
    .eq('active',true).maybeSingle(),
  session.supabase.from('organizations').select('id,active')
    .eq('id',org).eq('active',true).maybeSingle(),
 ]);
 if(me||oe)return fail('UNAVAILABLE',503);
 if(!membership||!organization||
  membership.user_id!==session.user.id||
  membership.organization_id!==org||membership.active!==true||
  organization.id!==org||organization.active!==true||
  !['owner','admin'].includes(membership.role))
  return fail('NOT_FOUND',404);
 const {data,error}=await session.supabase.rpc('evolution_import_batch_history',{
  p_org:org,p_batch:batch,
 });
 if(error)return fail(error.code==='42501'?'NOT_FOUND':'UNAVAILABLE',error.code==='42501'?404:503);
 if(!Array.isArray(data)||data.length<1||data.length>4)return fail('UNAVAILABLE',503);
 const clean:HistoryEvent[]=[];
 for(const item of data){
  if(!item||typeof item!=='object'||Array.isArray(item))
   return fail('UNAVAILABLE',503);
  const row=item as Record<string,unknown>;
  if(typeof row.action!=='string'||!actions.has(row.action)||
   typeof row.revision!=='number'||!Number.isSafeInteger(row.revision)||
   row.revision<1||row.revision>4||
   !isUuid(row.actorId)||typeof row.recordedAt!=='string'||
   !Number.isFinite(Date.parse(row.recordedAt))||
   row.recordedAt.length>50)
   return fail('UNAVAILABLE',503);
  clean.push({action:row.action,revision:row.revision,
   actorId:row.actorId,recordedAt:row.recordedAt});
 }
 if(clean.some((event,index)=>
    event.revision!==index+1||
    (index===0&&event.action!=='prepare')))
   return fail('UNAVAILABLE',503);
 return Response.json({batchId:batch,events:clean},{
  headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},
 });
}
