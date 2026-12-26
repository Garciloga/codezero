import { randomUUID } from "node:crypto";
import { ttActor, readJson, json, isUuid } from "../../../../../lib/time-tracking/server";
import { unitsInt } from "../../../../../lib/leave/engine";
export const runtime="nodejs";export const dynamic="force-dynamic";
const isDate=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v);
export async function POST(req:Request) {
  const b=await readJson(req,4096);
  if (!b) return json({error:"INVALID_JSON"},400);
  const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["leave-grant",30]});
  if ("error" in a) return a.error;
  if (!isUuid(b.employeeId)||!isUuid(b.policyId)||!isDate(b.effectiveDate)
    ||(b.expiresAt!==undefined&&b.expiresAt!==null&&!isDate(b.expiresAt))
    ||typeof b.cycleLabel!=="string"||b.cycleLabel.length<3||b.cycleLabel.length>50
    ||typeof b.units!=="number"||!Number.isFinite(b.units)||b.units<=0||b.units>10000)
    return json({error:"INVALID_GRANT"},400);
  const units=unitsInt(b.units)/10000;
  const kind=b.transactionType==="CARRYOVER_IN"?"CARRYOVER_IN":b.transactionType==="MANUAL_ADJUSTMENT"?"MANUAL_ADJUSTMENT":"ACCRUAL_GRANT";
  const {data,error}=await a.admin.rpc("leave_grant_bucket",{
    p_tenant:a.org,p_employee:b.employeeId,p_policy:b.policyId,p_actor:a.userId,
    p_idempotency:isUuid(b.idempotencyKey)?b.idempotencyKey:randomUUID(),
    p_cycle_label:b.cycleLabel,p_units:units,p_effective:b.effectiveDate,
    p_expires:b.expiresAt??null,p_type:kind
  });
  return error?json({error:"LEAVE_GRANT_FAILED",detail:error.message.slice(0,100)},409)
    :json({bucketId:data,employeeId:b.employeeId,policyId:b.policyId,grantedUnits:units},201);
}
