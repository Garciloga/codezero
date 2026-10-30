import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {selectCheckoutDiscount,type SelectedDiscount} from './commercial-policy.mjs';

export type EligibilityResult={ok:true;discount:SelectedDiscount|null}|{ok:false;error:string;status:number};

/** Selects the single best grant (no stacking) for a user. Shared by preview and checkout. */
export async function eligibleDiscount(admin:SupabaseClient,userClient:SupabaseClient,userId:string,plan:'starter'|'pro',purpose:'first_purchase'|'add_seats'|'plan_upgrade'='first_purchase',interval:'month'|'year'='month'):Promise<EligibilityResult>{
 const [profile,memberships]=await Promise.all([
  admin.from('profiles').select('id,status,deleted_at').eq('id',userId).maybeSingle(),
  userClient.from('organization_memberships').select('organization_id').eq('user_id',userId).eq('active',true).limit(101)
 ]);
 if(profile.error||!profile.data||profile.data.status!=='active'||profile.data.deleted_at)return {ok:false,error:'ACCOUNT_INACTIVE',status:403};
 if(memberships.error||!memberships.data||memberships.data.length>100)return {ok:false,error:'MEMBERSHIP_UNAVAILABLE',status:503};
 const candidateOrgs=[...new Set(memberships.data.map(m=>m.organization_id as string).filter(Boolean))];
 // Membership alone must never permit a discount for a suspended company.
 const {data:activeOrgs,error:orgError}=candidateOrgs.length
  ?await admin.from('organizations').select('id').in('id',candidateOrgs).eq('active',true).limit(101)
  :{data:[],error:null};
 if(orgError)return {ok:false,error:'ORGANIZATION_STATUS_UNAVAILABLE',status:503};
 const orgs=(activeOrgs??[]).map(o=>o.id as string);
 const columns='id,scope,target_user_id,organization_id,plan_name,billing_interval,percent_off,active,starts_at,expires_at,redemptions,max_redemptions,stripe_coupon_id';
 const queries=[
  admin.from('p0_discount_grants').select(columns).eq('target_user_id',userId).eq('plan_name',plan).eq('purpose',purpose).eq('billing_interval',interval).eq('active',true).limit(101)
 ];
 if(orgs.length)queries.push(admin.from('p0_discount_grants').select(columns).in('organization_id',orgs).eq('plan_name',plan).eq('purpose',purpose).eq('billing_interval',interval).eq('active',true).limit(101));
 const grants=await Promise.all(queries);
 if(grants.some(r=>r.error||!r.data||r.data.length>100))return {ok:false,error:'DISCOUNT_PREVIEW_UNAVAILABLE',status:503};
 try{
  return {ok:true,discount:selectCheckoutDiscount(grants.flatMap(g=>g.data??[]),{userId,organizationIds:orgs,plan,at:new Date().toISOString()})};
 }catch{return {ok:false,error:'DISCOUNT_CONFIGURATION_INVALID',status:503};}
}
