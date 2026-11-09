import "server-only";
import {createAdminSupabase} from "../admin";
type Admin=ReturnType<typeof createAdminSupabase>;
export type PeriodEditBlocker="PERIOD_LOCKED"|"TIMESHEET_APPROVED_REQUIRES_REJECTION";
/** Corrections must not alter a signed/approved timecard until a supervisor
 * explicitly withdraws its approval. Closed periods are never edited here. */
export async function periodEditBlocker(
  admin:Admin,org:string,employeeId:string,day:string,branchId:string|null
):Promise<PeriodEditBlocker|null>{
 const {data:periods,error}=await admin.from("tt_payroll_periods")
   .select("id,status,branch_id").eq("organization_id",org)
   .lte("starts_on",day).gte("ends_on",day);
 if(error)throw Error("PERIOD_STATE_UNAVAILABLE");
 const period=(periods??[]).find(p=>p.branch_id&&p.branch_id===branchId)
   ??(periods??[]).find(p=>!p.branch_id);
 if(!period)return null;
 if(period.status==="LOCKED"||period.status==="EXPORTED")return "PERIOD_LOCKED";
 const {data:signoff,error:se}=await admin.from("tt_employee_period_signoffs")
   .select("status").eq("organization_id",org)
   .eq("period_id",period.id).eq("employee_id",employeeId).maybeSingle();
 if(se)throw Error("TIMESHEET_SIGNOFF_UNAVAILABLE");
 if(signoff?.status==="SUPERVISOR_APPROVED")return "TIMESHEET_APPROVED_REQUIRES_REJECTION";
 return null;
}
