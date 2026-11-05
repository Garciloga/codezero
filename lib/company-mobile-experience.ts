import 'server-only';
import type {createServerSupabase} from './supabase-server';
import {isUuid} from './workspace-sandbox';

/** Presentation mode, never a role, plan, entitlement or privacy override. */
export type CompanyMobileExperience='classic'|'pocket';
export function selectedMobileExperience(value:unknown):CompanyMobileExperience{
 return value==='pocket'?'pocket':'classic';
}
/** A member's selected tenant is already established by accountNavigation().
 * Without the migration or a valid row, preserve existing company mobile UI.
 * Users without any company retain the personal Pocket launch experience.
 */
export async function readCompanyMobileExperience(
 supabase:Awaited<ReturnType<typeof createServerSupabase>>,
 organizationId:string|null
):Promise<CompanyMobileExperience>{
 if(!organizationId)return 'pocket';
 if(!isUuid(organizationId))return 'classic';
 try{
  const {data,error}=await supabase.from('organization_mobile_experience')
   .select('experience').eq('organization_id',organizationId).maybeSingle();
  if(error)return 'classic';
  return selectedMobileExperience(data?.experience);
 }catch{return 'classic';}
}
