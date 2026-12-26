import "server-only";
import {createAdminSupabase} from "../admin";
import {dateCovered,rangeCovered,firstEmploymentDate,type EmploymentWindow} from "./employment-dates";
type Admin=ReturnType<typeof createAdminSupabase>;
export type EmployeeHireReference={
  id:string;user_id:string|null;hired_on:string|null;terminated_on:string|null
};
export type EmploymentGuard={
  windows:EmploymentWindow[];
  contractBased:boolean;
  firstStart:string|null;
  covers:(date:string)=>boolean;
  coversPeriod:(start:string,end:string)=>boolean;
};
/**
 * Canonical employment span for a single employee and organization.
 * Contract data wins over legacy tt_employees.hired_on when available.
 * Incomplete historic employee records preserve existing behavior until HR adds a contract,
 * rather than inferring a fictitious hire date from account creation.
 */
export async function readEmploymentGuard(admin:Admin,org:string,employee:EmployeeHireReference):Promise<EmploymentGuard> {
  const query=admin.from("hr_employee_contracts")
    .select("started_on,ended_on,contract_status").eq("organization_id",org)
    .neq("contract_status","DRAFT");
  const {data:contracts,error}=employee.user_id
    ?await query.eq("user_id",employee.user_id).order("started_on")
    :await query.eq("tt_employee_id",employee.id).order("started_on");
  if(error)throw new Error("HR_EMPLOYMENT_WINDOW_UNAVAILABLE");
  const windows:EmploymentWindow[]=contracts?.length
    ?contracts.map(c=>({start:c.started_on,end:c.ended_on}))
    :employee.hired_on?[{start:employee.hired_on,end:employee.terminated_on}]:[];
  return {
    windows,contractBased:Boolean(contracts?.length),firstStart:firstEmploymentDate(windows),
    covers:date=>windows.length?dateCovered(date,windows):true,
    coversPeriod:(start,end)=>windows.length?rangeCovered(start,end,windows):true
  };
}
/** Only expose the earliest actual hire; do not fabricate leave/timecard cycles before it. */
export async function readEmployeeFirstStart(admin:Admin,org:string,employeeId:string):Promise<string|null> {
  const {data:employee,error}=await admin.from("tt_employees")
    .select("id,user_id,hired_on,terminated_on")
    .eq("organization_id",org).eq("id",employeeId).maybeSingle();
  if(error||!employee)throw new Error("HR_EMPLOYEE_UNAVAILABLE");
  return (await readEmploymentGuard(admin,org,employee)).firstStart;
}
