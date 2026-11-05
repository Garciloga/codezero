import 'server-only';
import {createAdminSupabase} from './admin';
import {workspaceUser} from './workspace-server';
import {isUuid} from './workspace-sandbox';

export const FREE_EMPLOYEE_LIMIT=5 as const;

type FreeMembership={organization_id:string;user_id:string;display_name:string;role:'owner'|'employee';joined_at:string};
type FreeOrganization={id:string;owner_id:string;name:string;created_at:string;active:boolean;upgrade_checkout_expires_at?:string|null};
type FreeInvitation={id:string;email:string;expires_at:string;created_at:string};

export async function freeOrganizationsForCurrentUser(){
 const session=await workspaceUser();
 if(!session)return null;
 const admin=createAdminSupabase();
 const {data:memberships,error}=await admin.from('free_organization_memberships')
  .select('organization_id,role').eq('user_id',session.user.id).limit(50);
 if(error)throw Error('FREE_ORGANIZATIONS_UNAVAILABLE');
 const ids=(memberships??[]).map(m=>m.organization_id as string);
 const {data:allOrganizations,error:organizationsError}=ids.length
  ?await admin.from('free_organizations').select('id,owner_id,name,created_at,active').in('id',ids)
  :{data:[],error:null};
 const organizations=(allOrganizations??[]).filter(o=>o.active);
 if(organizationsError)throw Error('FREE_ORGANIZATIONS_UNAVAILABLE');
 return {session,organizations:(organizations??[]) as FreeOrganization[],
  memberships:memberships??[],canCreate:!(allOrganizations??[]).some(o=>o.owner_id===session.user.id)};
}

export async function freeOrganizationForCurrentUser(organizationId:string){
 if(!isUuid(organizationId))return null;
 const session=await workspaceUser();
 if(!session)return null;
 const admin=createAdminSupabase();
 // Check membership *before* reading any organization-specific resource with the service role.
 const {data:own,error:membershipError}=await admin.from('free_organization_memberships')
  .select('organization_id,user_id,display_name,role,joined_at')
  .eq('organization_id',organizationId).eq('user_id',session.user.id).maybeSingle();
 if(membershipError||!own)return null;
 const {data:organization,error:orgError}=await admin.from('free_organizations')
  .select('id,owner_id,name,created_at,active,upgrade_checkout_expires_at').eq('id',organizationId).eq('active',true).maybeSingle();
 if(orgError||!organization)return null;
 const {data:members,error:memberError}=await admin.from('free_organization_memberships')
  .select('organization_id,user_id,display_name,role,joined_at').eq('organization_id',organizationId).order('joined_at');
 if(memberError)throw Error('FREE_ORGANIZATION_UNAVAILABLE');
 const isOwner=own.role==='owner'&&organization.owner_id===session.user.id;
 let invitations:FreeInvitation[]=[];
 if(isOwner){
  const result=await admin.from('free_organization_invitations').select('id,email,expires_at,created_at')
   .eq('organization_id',organizationId).is('revoked_at',null).is('accepted_at',null)
   .gt('expires_at',new Date().toISOString()).order('created_at');
  if(result.error)throw Error('FREE_INVITATIONS_UNAVAILABLE');
  invitations=(result.data??[]) as FreeInvitation[];
 }
 // Employees can see capacity without learning pending invitee email addresses.
 const pendingCount=isOwner?invitations.length:(await admin.from('free_organization_invitations')
  .select('id',{count:'exact',head:true}).eq('organization_id',organizationId)
  .is('revoked_at',null).is('accepted_at',null).gt('expires_at',new Date().toISOString())).count??0;
 const occupied=(members??[]).filter(m=>m.role==='employee').length+pendingCount;
 return {session,organization:organization as FreeOrganization,own:own as FreeMembership,
  members:(members??[]) as FreeMembership[],invitations,isOwner,
  occupied,remaining:Math.max(0,FREE_EMPLOYEE_LIMIT-occupied),
  isUpgradePending:Boolean(organization.upgrade_checkout_expires_at&&Date.parse(organization.upgrade_checkout_expires_at)>Date.now())};
}
