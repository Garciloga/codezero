import { ttActor, readJson, json } from "../../../../../lib/time-tracking/server";
import { prepareLeave } from "../../../../../lib/leave/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(req:Request) {
  const body = await readJson(req,16_384);
  if (!body) return json({error:"INVALID_JSON"},400);
  const a=await ttActor(req,body.organizationId,{mutating:true,need:"member",rate:["leave-preview",120]});
  if ("error" in a) return a.error;
  try {
    const p=await prepareLeave(a,body);
    return json({employeeId:p.employeeId,policyId:p.policy.id,category:p.policy.category,
      jurisdiction:p.policy.jurisdiction_code,dates:{start:p.startDate,end:p.endDate},
      calendarDays:p.net.calendarDays,netDeductibleUnits:p.net.netUnits,
      excludedDates:p.net.excluded,workDates:p.net.workDates,
      projectedAvailableUnits:p.balance.availableUnits,projectedSufficient:p.unmetered||p.balance.sufficient,
      projectionOnly:p.needsFutureAccrual,policyWarnings:p.policyWarnings,
      canQueueFuture:p.needsFutureAccrual&&p.balance.sufficient&&p.policyWarnings.length===0&&
        !p.partialRequested&&p.policy.jurisdiction_code==="MX_LFT"&&
        p.policy.category==="VACATION_STATUTORY"&&
        p.policy.policy_config?.accrual_and_tenure?.frequency==="ANNUAL_ANNIVERSARY"&&
        p.policy.policy_config?.unit_settings?.tracking_unit==="DAYS",
      partialInterval:p.partialInterval,partialBlocker:p.partialBlocker,employeeTimezone:p.employeeTimezone,
      partialLeavePreviewOnly:p.partialRequested&&!p.partialInterval,
      canSubmitNow:p.policyWarnings.length===0 && (!p.partialRequested||!!p.partialInterval)
        &&(p.unmetered||(!p.needsFutureAccrual&&p.balance.sufficient))});
  } catch(e) {
    return json({error:(e as Error).message.split(":")[0]},409);
  }
}
