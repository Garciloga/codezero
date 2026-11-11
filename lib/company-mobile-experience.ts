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

/** Request-local directory for the already-authorized profile choices.
 * Count and advance by actual rows so a lower Data API cap cannot hide tenants.
 * The caller's session/RLS remains authoritative; no cross-request cache. */
export async function readCompanyMobileExperiences(
 supabase:Awaited<ReturnType<typeof createServerSupabase>>,
 organizationIds:readonly string[]
):Promise<Map<string,CompanyMobileExperience>>{
 const modes=new Map<string,CompanyMobileExperience>(organizationIds.map(id=>[id,'classic']));
 const ids=[...new Set(organizationIds.filter(isUuid))];
 if(ids.length===1){modes.set(ids[0],await readCompanyMobileExperience(supabase,ids[0]));return modes;}
 for(let start=0;start<ids.length;start+=100){
  const batch=ids.slice(start,start+100);
  const loaded=new Map<string,CompanyMobileExperience>();
  let offset=0;
  try{
   while(true){
    const {data,error,count}=await supabase.from('organization_mobile_experience')
     .select('organization_id,experience',{count:'exact'}).in('organization_id',batch)
     .order('organization_id').range(offset,offset+99);
    if(error||!data||count===null||(!data.length&&offset<count))throw Error('MOBILE_MODES_UNAVAILABLE');
    for(const row of data){
     if(batch.includes(row.organization_id))loaded.set(row.organization_id,selectedMobileExperience(row.experience));
    }
    offset+=data.length;
    if(offset>=count)break;
   }
   for(const [id,mode] of loaded)modes.set(id,mode);
  }catch{/* Same conservative presentation fallback as the single-tenant reader. */}
 }
 return modes;
}
