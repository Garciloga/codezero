/** Modelo de fecha de alta y validación del expediente laboral (sin nómina). */
export const CONTRACT_TYPES = ["INDEFINITE","FIXED_TERM","TEMPORARY","INTERNSHIP","APPRENTICESHIP","OTHER"] as const;
export type ContractType = typeof CONTRACT_TYPES[number];
export type ChangeType = "INITIAL" | "PROMOTION" | "CONDITIONS";
export type ContractInput = {
  startDate:string; endDate:string|null; contractType:ContractType; countryCode:string;
  effectiveDate:string; changeType:ChangeType; jobTitle:string; jobLevel:string|null;
  department:string|null; legalEntity:string|null; workLocation:string|null;
  hoursPerWeek:number|null; workingDays:number[]; probationEndsOn:string|null;
  compensationAmount:number|null; compensationCurrency:string;
  compensationFrequency:"HOURLY"|"WEEKLY"|"BIWEEKLY"|"MONTHLY"|"ANNUAL";
  notes:string|null;
};

export function isoDate(value:unknown):value is string {
  if (typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value+"T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10)===value;
}
/** Inclusive bounds; no hours, leave or attendance obligations outside actual employment. */
export function inEmploymentWindow(day:string, start:string|null, end:string|null):boolean {
  return isoDate(day) && (!start || day>=start) && (!end || day<=end);
}
export function clippedEmploymentWindow(
  periodStart:string, periodEnd:string, contractStart:string, contractEnd:string|null
):{start:string;end:string}|null {
  if (![periodStart,periodEnd,contractStart].every(isoDate) || (contractEnd&&!isoDate(contractEnd))) return null;
  const start=periodStart>contractStart?periodStart:contractStart;
  const end=contractEnd&&periodEnd>contractEnd?contractEnd:periodEnd;
  return start<=end?{start,end}:null;
}
export function parseContractInput(form:FormData, action:"create"|"conditions"):ContractInput {
  const str=(key:string,max=160)=>String(form.get(key)??"").trim().slice(0,max+1);
  const optional=(key:string,max=160)=>str(key,max)||null;
  const startDate=str("start_date",10),endDate=optional("end_date",10);
  const effectiveDate=str("effective_date",10)||startDate;
  const countryCode=(str("country_code",2)||"MX").toUpperCase();
  const contractType=str("contract_type") as ContractType;
  const changeType=(action==="create"?"INITIAL":str("change_type")) as ChangeType;
  const jobTitle=str("job_title"), jobLevel=optional("job_level");
  const department=optional("department"),legalEntity=optional("legal_entity"),workLocation=optional("work_location");
  const hoursRaw=str("hours_per_week",8), hoursPerWeek=hoursRaw===""?null:Number(hoursRaw);
  const daysRaw=str("working_days",40)||"1,2,3,4,5";
  const workingDays=[...new Set(daysRaw.split(",").map(Number))].sort((a,b)=>a-b);
  const probationEndsOn=optional("probation_ends_on",10);
  const compensationRaw=str("compensation_amount",22);
  const compensationAmount=compensationRaw===""?null:Number(compensationRaw);
  const compensationCurrency=(str("compensation_currency",3)||"MXN").toUpperCase();
  const compensationFrequency=(str("compensation_frequency")||"MONTHLY") as ContractInput["compensationFrequency"];
  const notes=optional("notes",3000);
  if (!isoDate(startDate)|| (endDate!==null && (!isoDate(endDate)||endDate<startDate)))
    throw new Error("INVALID_CONTRACT_DATES");
  if (action==="create"&&effectiveDate!==startDate)throw new Error("INITIAL_VERSION_DATE_MISMATCH");
  if (!isoDate(effectiveDate)||effectiveDate<startDate||(endDate!==null&&effectiveDate>endDate))
    throw new Error("INVALID_EFFECTIVE_DATE");
  if (!CONTRACT_TYPES.includes(contractType)||!/^([A-Z]{2})$/.test(countryCode))
    throw new Error("INVALID_CONTRACT_TYPE");
  if (!["INITIAL","PROMOTION","CONDITIONS"].includes(changeType)||
      (action==="conditions"&&changeType==="INITIAL")) throw new Error("INVALID_CHANGE_TYPE");
  if (jobTitle.length<2||jobTitle.length>160||String(form.get("job_title")??"").trim().length>160)
    throw new Error("INVALID_JOB_TITLE");
  if (["job_level","department","legal_entity","work_location"].some(k=>String(form.get(k)??"").trim().length>160))
    throw new Error("FIELD_TOO_LONG");
  if (hoursPerWeek!==null&&(!Number.isFinite(hoursPerWeek)||hoursPerWeek<0||hoursPerWeek>80)) throw new Error("INVALID_HOURS");
  if (!workingDays.length||workingDays.length>7||workingDays.some(n=>!Number.isInteger(n)||n<1||n>7)) throw new Error("INVALID_WORKING_DAYS");
  if (probationEndsOn!==null&&!isoDate(probationEndsOn)) throw new Error("INVALID_PROBATION_DATE");
  if (compensationAmount!==null&&(!Number.isFinite(compensationAmount)||compensationAmount<0||compensationAmount>999999999999.99))
    throw new Error("INVALID_COMPENSATION");
  if (!/^[A-Z]{3}$/.test(compensationCurrency)||
      !["HOURLY","WEEKLY","BIWEEKLY","MONTHLY","ANNUAL"].includes(compensationFrequency))
    throw new Error("INVALID_COMPENSATION_UNIT");
  if (String(form.get("notes")??"").trim().length>3000) throw new Error("NOTES_TOO_LONG");
  return {startDate,endDate,contractType,countryCode,effectiveDate,changeType,jobTitle,jobLevel,
    department,legalEntity,workLocation,hoursPerWeek,workingDays,probationEndsOn,
    compensationAmount,compensationCurrency,compensationFrequency,notes};
}
