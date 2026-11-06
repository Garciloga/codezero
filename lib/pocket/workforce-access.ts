import 'server-only';
import {createServerSupabase} from '../supabase-server';

/**
 * Presentation-only capability snapshot for the CURRENT selected organization.
 * Never use these booleans as authorization for a mutation: attendance and
 * leave endpoints recheck the authenticated actor, company and permissions.
 */
export type PocketWorkforceAccess={
  paidTimeTracking:boolean;
  canRequestTimeOff:boolean;
  canManageTimeOff:boolean;
  needsEmployeeRecord:boolean;
};

const unavailable: PocketWorkforceAccess={
  paidTimeTracking:false,
  canRequestTimeOff:false,
  canManageTimeOff:false,
  needsEmployeeRecord:false,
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
    const isAdmin=row.role==='owner'||row.role==='admin';
    return {
      paidTimeTracking:true,
      canRequestTimeOff:hasEmployee,
      canManageTimeOff:isAdmin,
      needsEmployeeRecord:!hasEmployee,
    };
  }catch{
    // A failed RLS / RPC check must never be interpreted as an entitlement.
    return {...unavailable};
  }
}
