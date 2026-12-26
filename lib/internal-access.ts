import 'server-only';
import {createAdminSupabase} from './admin';

export const INTERNAL_ROLES = {
  general_admin: {label:'General administration',permissions:['staff.view','support.view','support.reply','cs.view','sales.view','marketing.view','academic.view','engineering.view','security.audit']},
  finance: {label:'Finance and accounting',permissions:['finance.view','finance.write','finance.export','finance.tax_review']},
  support: {label:'Technical support',permissions:['support.view','support.reply']},
  customer_success: {label:'Customer Success',permissions:['cs.view','support.view']},
  sales: {label:'Sales',permissions:['sales.view']},
  marketing: {label:'Marketing',permissions:['marketing.view']},
  academic: {label:'Academic quality',permissions:['academic.view']},
  engineering: {label:'Engineering',permissions:['engineering.view']},
  security: {label:'Security audit',permissions:['security.audit','staff.view']}
} as const;
export const PERMISSIONS = [
  'staff.view','finance.view','finance.write','finance.export','finance.tax_review',
  'support.view','support.reply','cs.view','sales.view','marketing.view',
  'academic.view','academic.edit','academic.approve','engineering.view','security.audit',
  'customer.learning.view','customer.community.write'
] as const;
export type Permission = typeof PERMISSIONS[number];
export type InternalRole = keyof typeof INTERNAL_ROLES;
export function validPermission(value:string):value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
export function validInternalRole(value:string):value is InternalRole {
  return Object.prototype.hasOwnProperty.call(INTERNAL_ROLES,value);
}
export async function getInternalAccess(userId:string) {
  const admin=createAdminSupabase();
  const {data:profile,error:profileError}=await admin.from('profiles').select('role,status,deleted_at').eq('id',userId).maybeSingle();
  if(profileError||!profile||profile.status!=='active'||profile.deleted_at)return {owner:false,staff:false,permissions:new Set<Permission>()};
  if(profile.role==='owner')return {owner:true,staff:true,permissions:new Set<Permission>(PERMISSIONS)};
  const {data:staff,error:staffError}=await admin.from('platform_staff').select('role_key,active').eq('user_id',userId).maybeSingle();
  if(staffError||!staff?.active||!validInternalRole(staff.role_key))return {owner:false,staff:false,permissions:new Set<Permission>()};
  const {data:additional,error:grantError}=await admin.from('platform_staff_role_grants').select('role_key').eq('user_id',userId);
  if(grantError)return {owner:false,staff:false,permissions:new Set<Permission>()}; // Always fail closed
  const permissions=new Set<Permission>(INTERNAL_ROLES[staff.role_key].permissions as readonly Permission[]);
  for(const grant of additional??[]){
    if(!validInternalRole(grant.role_key))continue;
    for(const permission of INTERNAL_ROLES[grant.role_key].permissions)permissions.add(permission as Permission);
  }
  const {data:overrides,error:overrideError}=await admin.from('platform_permission_overrides').select('permission_key,effect').eq('user_id',userId);
  if(overrideError) return {owner:false,staff:false,permissions:new Set<Permission>()}; // Fail closed
  for(const override of overrides??[]){
    if(!validPermission(override.permission_key))continue;
    if(override.effect==='deny')permissions.delete(override.permission_key);
    if(override.effect==='allow'&&!override.permission_key.startsWith('customer.'))permissions.add(override.permission_key);
  }
  return {owner:false,staff:true,permissions};
}
export async function requireInternalPermission(userId:string,permission:Permission){
  const access=await getInternalAccess(userId);
  if(!access.staff||!access.permissions.has(permission))throw new Error('FORBIDDEN');
  return access;
}
