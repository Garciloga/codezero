import {commercialActor} from '../../../../lib/commercial-route-auth';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const org=new URL(req.url).searchParams.get('organization');
 const a=await commercialActor(req,org,false,false);
 if('error' in a)return a.error;
 // Old and Enterprise Live rights are independent sources. RLS restricts
 // access to the tenant and the current user's licensed seats.
 const [ent,seats,live,liveSeats]=await Promise.all([
  a.supabase.from('organization_module_entitlements').select('entitlement_key,seat_limit,valid_until,active')
   .eq('organization_id',a.org).eq('active',true),
  a.supabase.from('organization_module_seats').select('entitlement_key')
   .eq('organization_id',a.org).eq('user_id',a.user.id),
  a.supabase.from('enterprise_live_license_grants').select('entitlement_key,quantity,paid_until,order_id')
   .eq('organization_id',a.org).eq('status','active').gt('paid_until',new Date().toISOString()),
  a.supabase.from('enterprise_live_license_seats').select('entitlement_key,order_id')
   .eq('organization_id',a.org).eq('user_id',a.user.id)
 ]);
 if(ent.error||seats.error||live.error||liveSeats.error)
  return Response.json({error:'UNAVAILABLE'},{status:503});
 type License={key:string;validUntil:string;seatBased:boolean;seatLimit:number;usable:boolean};
 const result=new Map<string,License>();
 const mine=new Set((seats.data??[]).map(s=>s.entitlement_key));
 for(const e of ent.data??[]){
  if(Date.parse(e.valid_until)<=Date.now())continue;
  result.set(e.entitlement_key,{key:e.entitlement_key,validUntil:e.valid_until,
   seatBased:e.seat_limit>0,seatLimit:e.seat_limit,
   usable:e.seat_limit===0||mine.has(e.entitlement_key)});
 }
 const liveMine=new Set((liveSeats.data??[]).map(s=>s.order_id+':'+s.entitlement_key));
 for(const e of live.data??[]){
  if(Date.parse(e.paid_until)<=Date.now())continue;
  const canUse=liveMine.has(e.order_id+':'+e.entitlement_key);
  const existing=result.get(e.entitlement_key);
  if(existing){
   existing.usable=existing.usable||canUse;
   if(Date.parse(existing.validUntil)<Date.parse(e.paid_until))existing.validUntil=e.paid_until;
   if(existing.seatBased)existing.seatLimit=Math.max(existing.seatLimit,e.quantity);
  }else result.set(e.entitlement_key,{key:e.entitlement_key,validUntil:e.paid_until,
   seatBased:true,seatLimit:e.quantity,usable:canUse});
 }
 return Response.json({entitlements:[...result.values()]},{headers:{'Cache-Control':'private, no-store'}});
}