import {billingEnforcementEnabled} from './garciloga-billing-policy.ts';
import { workspaceEnabled } from './workspace-sandbox.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
export async function loadWorkspaceSession(env:Record<string,string|undefined>,create:()=>Promise<SupabaseClient>){
 if(!workspaceEnabled(env))return null;
 const supabase=await create();
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)return null;
 const {data:profile,error:profileError}=await supabase.from('profiles').select((billingEnforcementEnabled(env)?'id,status,role,full_name,plan_name,stripe_subscription_id,billing_status,paid_access_until':'id,status,role,full_name,plan_name') as 'id,status,role,full_name,plan_name').eq('id',user.id).single();
 if(profileError||profile?.status!=='active'||profile.id!==user.id)return null;
 return {supabase,user,profile};
}
