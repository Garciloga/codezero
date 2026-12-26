import 'server-only';
import {createServerSupabase} from '../supabase-server';
import {readWorkforcePermission} from '../workforce-permissions-server';
import {pocketTeamRole,type PocketTeamRole} from './team-modules.mjs';

/**
 * Presentation-only capability snapshot for the CURRENT selected organization.
 * Never use these booleans as authorization for a mutation: attendance and
 * leave endpoints recheck the authenticated actor, company and permissions.
 */
export type PocketWorkforceAccess={
  paidTimeTracking:boolean;
  canViewTimeTracking:boolean;
  canEditTimeTracking:boolean;
  canViewTimeOff:boolean;
  canRequestTimeOff:boolean;
  canManageTimeOff:boolean;
  needsEmployeeRecord:boolean;
  /** Bloque 11: perfil para mostrar las operaciones de personal en Pocket. */
  teamRole:PocketTeamRole|null;
};

const unavailable: PocketWorkforceAccess={
  paidTimeTracking:false,
  canViewTimeTracking:false,
  canEditTimeTracking:false,
  canViewTimeOff:false,
  canRequestTimeOff:false,
  canManageTimeOff:false,
  needsEmployeeRecord:false,
  teamRole:null,
};

export async function readPocketWorkforceAccess(organizationId:string|null):Promise<PocketWorkforceAccess>{
  if(!organizationId)return {...unavailable};
  try{
    const supabase=await createServerSupabase();
    const {data:granted,error:grantError}=await supabase.rpc('has_module_access',{
      p_org:organizationId,p_entitlement:'time_tracking'
    });
    if(grantError||granted!==true)return {...unavailable};
    const {data:context,error:contextError}=await supabase.rpc('tt_my_context',{p_org:organizationId});
    const row=context as {role?:string|null;employee_id?:string|null}|null;
    if(contextError||!row?.role)return {...unavailable};
    const hasEmployee=typeof row.employee_id==='string'&&row.employee_id.length>0;
    const role=row.role;
    const isAdmin=role==='owner'||role==='admin';
    const isManager=isAdmin||role==='manager'||role==='supervisor';
    const {data:{user}}=await supabase.auth.getUser();
    if(!user)return {...unavailable};
    const [timeTracking,timeOff]=await Promise.all([
      readWorkforcePermission(organizationId,user.id,role,'time_tracking'),
      readWorkforcePermission(organizationId,user.id,role,'time_off')
    ]);
    return {
      paidTimeTracking:true,
      canViewTimeTracking:timeTracking.canView,
      canEditTimeTracking:timeTracking.canEdit,
      canViewTimeOff:timeOff.canView&&(hasEmployee||isManager),
      canRequestTimeOff:timeOff.canView&&timeOff.canEdit&&hasEmployee,
      canManageTimeOff:isAdmin,
      needsEmployeeRecord:!hasEmployee,
      teamRole:pocketTeamRole(role),
    };
  }catch{
    // A failed RLS / RPC check must never be interpreted as an entitlement.
    return {...unavailable};
  }
}
