'use server';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {runOwnerLab,type V100LabResponse} from '../../../lib/nara/experimental-v100/owner-lab';
export async function runNaraV100(scenario:unknown):Promise<V100LabResponse>{
 return runOwnerLab(scenario,{
  enabled:()=>process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED==='1'&&process.env.GARCILOGA_NARA_V100_LAB_ENABLED==='1',
  authorizeOwner:async()=>{const supabase=await createServerSupabase();const {data:{user},error}=await supabase.auth.getUser();if(error||!user)throw Error('UNAUTHORIZED');await requireOwner(user.id);}
 });
}
