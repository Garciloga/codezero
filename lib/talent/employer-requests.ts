import 'server-only';
import {getServerUser} from '../supabase-server';
import {createAdminSupabase} from '../admin';
import {isUuid} from '../workspace-sandbox';

/** Compradores: administración de su empresa, no roles internos de Talent. */
const EMPLOYER_ROLES=new Set(['owner','admin']);
export const employerRoles=EMPLOYER_ROLES;

export async function employerAccess(organizationId:string){
 if(!isUuid(organizationId))return null;
 const {data:{user}}=await getServerUser();
 if(!user)return null;
 const admin=createAdminSupabase();
 const [member,company,profile]=await Promise.all([
  admin.from('organization_memberships').select('role,active').eq('organization_id',organizationId).eq('user_id',user.id).maybeSingle(),
  admin.from('organizations').select('id,name,active').eq('id',organizationId).maybeSingle(),
  admin.from('profiles').select('status').eq('id',user.id).maybeSingle(),
 ]);
 if(member.error||company.error||profile.error)throw Error('TALENT_EMPLOYER_UNAVAILABLE');
 if(!member.data?.active||!EMPLOYER_ROLES.has(member.data.role)||!company.data?.active||profile.data?.status!=='active')return null;
 return {admin,user,organization:company.data,role:member.data.role};
}
