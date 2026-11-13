import {readEmployeeFirstStart} from "../../../../../lib/hr/employment-window-server";
import { ttActor, isUuid, json, loadEmployeeContext } from "../../../../../lib/time-tracking/server";
import { dateInZone } from "../../../../../lib/leave/engine";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request) {
  const q=new URL(req.url).searchParams;
  const a=await ttActor(req,q.get("organizationId"),{mutating:false,need:"member",rate:["leave-balance",120]});
  if ("error" in a) return a.error;
  const employeeId=q.get("employeeId")&&q.get("employeeId")!=="me"?q.get("employeeId"):a.employeeId;
  if (!isUuid(employeeId)||(!a.isAdmin&&employeeId!==a.employeeId)) return json({error:"NOT_FOUND"},404);
  const ctx=await loadEmployeeContext(a.admin,a.org,employeeId,new Date().toISOString().slice(0,10));
  if (!ctx) return json({error:"NOT_FOUND"},404);
  const today=dateInZone(new Date().toISOString(),ctx.timezone);
  const policyId=q.get("policyId");
  const firstStart=await readEmployeeFirstStart(a.admin,a.org,employeeId).catch(()=>undefined);
  if(firstStart===undefined)return json({error:"EMPLOYMENT_WINDOW_UNAVAILABLE"},503);
  let query=a.admin.from("leave_bucket_balances").select("policy_id,bucket_id,effective_from,expires_at,available_units")
    .eq("tenant_id",a.org).eq("employee_id",employeeId).lte("effective_from",today)
    .or(`expires_at.is.null,expires_at.gte.${today}`);
  if (!a.isAdmin&&firstStart)query=query.gte("effective_from",firstStart);
  if (isUuid(policyId)) query=query.eq("policy_id",policyId);
  const {data,error}=await query;
  if (error) return json({error:"LEAVE_BALANCE_UNAVAILABLE"},503);
  const rows=(data??[]).filter(x=>!x.expires_at||x.expires_at>=today);
  const byPolicy:Record<string,{availableUnits:number;buckets:Array<{bucketId:string;expiresAt:string|null;units:number}>}>={};
  for (const r of rows) {
    const group=byPolicy[r.policy_id]??={availableUnits:0,buckets:[]};
    const amount=Number(r.available_units);
    group.availableUnits=Math.round((group.availableUnits+amount)*10000)/10000;
    group.buckets.push({bucketId:r.bucket_id,expiresAt:r.expires_at,units:amount});
  }
  return json({employeeId,asOf:today,policies:byPolicy});
}
