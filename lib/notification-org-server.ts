import 'server-only';
import {workspaceUser} from './workspace-server';
import {createAdminSupabase} from './admin';
import {notificationEmailSandboxEnabled} from './notification-email-policy.mjs';
import {
 validNotificationOrganization,canManageNotificationOrganization
} from './notification-delivery-policy.mjs';

/** Never trust a user id or role supplied by a browser. */
export async function notificationOrganizationAdminContext(organizationId:string){
 if(!notificationEmailSandboxEnabled()||!validNotificationOrganization(organizationId))return null;
 const session=await workspaceUser();
 if(!session||session.profile.status!=='active')return null;
 const admin=createAdminSupabase();
 const [membership,organization]=await Promise.all([
  admin.from('organization_memberships').select('active,role')
   .eq('organization_id',organizationId).eq('user_id',session.user.id).maybeSingle(),
  admin.from('organizations').select('id,name,active')
   .eq('id',organizationId).maybeSingle()
 ]);
 if(membership.error||organization.error)throw Error('NOTIFICATION_ORG_UNAVAILABLE');
 if(!canManageNotificationOrganization(membership.data,organization.data))return null;
 return {admin,session,organization:organization.data!};
}
