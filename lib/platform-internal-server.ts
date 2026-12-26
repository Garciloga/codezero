import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';

/** Trusted server-only lookup of the unique complimentary founder company.
 * This is not an access grant: every sensitive route still checks live membership,
 * platform role and business permissions. The table is never readable in the browser.
 */
export async function isPlatformInternalOrganization(org:string):Promise<boolean>{
 if(!isUuid(org))return false;
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('platform_internal_organizations')
  .select('organization_id').eq('organization_id',org).eq('enabled',true).maybeSingle();
 if(error)throw Error('INTERNAL_ORG_STATUS_UNAVAILABLE');
 return Boolean(data);
}
export async function platformInternalOrganizationForOwner(userId:string){
 if(!isUuid(userId))return null;
 const admin=createAdminSupabase();
 const {data:internal,error}=await admin.from('platform_internal_organizations')
  .select('organization_id,platform_owner_id')
  .eq('platform_owner_id',userId).eq('enabled',true).maybeSingle();
 if(error)throw Error('INTERNAL_ORG_STATUS_UNAVAILABLE');
 if(!internal)return null;
 const [{data:profile},{data:member},{data:organization}]=await Promise.all([
  admin.from('profiles').select('role,status').eq('id',userId).maybeSingle(),
  admin.from('organization_memberships').select('role,active')
   .eq('organization_id',internal.organization_id).eq('user_id',userId).maybeSingle(),
  admin.from('organizations').select('name,active').eq('id',internal.organization_id).maybeSingle()
 ]);
 if(profile?.role!=='owner'||profile.status!=='active'||member?.role!=='owner'||!member.active||!organization?.active)
  return null;
 return {id:internal.organization_id,name:organization.name};
}
