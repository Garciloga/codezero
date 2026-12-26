import "server-only";
import {createAdminSupabase} from "./admin";

export type WorkforcePermissionModule = "time_off" | "time_tracking";
export type WorkforceModulePermission = {canView:boolean;canEdit:boolean};

/**
 * Missing override preserves preexisting employee self-service, NOT admin powers.
 * Owner/admin are role-protected and cannot be downgraded by these grants.
 * Fail closed on database errors: apply the migration before deploying this code.
 */
export async function readWorkforcePermission(
  organizationId:string,userId:string,role:string,
  module:WorkforcePermissionModule
):Promise<WorkforceModulePermission>{
  if(role==="owner"||role==="admin")return {canView:true,canEdit:true};
  const {data,error}=await createAdminSupabase()
    .from("organization_member_module_permissions")
    .select("can_view,can_edit")
    .eq("organization_id",organizationId).eq("user_id",userId)
    .eq("module",module).maybeSingle();
  if(error)throw new Error("WORKFORCE_PERMISSION_UNAVAILABLE");
  return {
    canView:data?.can_view!==false,
    canEdit:data?.can_edit!==false && data?.can_view!==false
  };
}
