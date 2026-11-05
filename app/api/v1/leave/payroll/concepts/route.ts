// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
const TYPES=new Set(["VACATION_STATUTORY","PERSONAL_PTO","SICK_LEAVE_COMPANY",
 "SICK_LEAVE_SOCIAL_SECURITY","MATERNITY_PATERNITY","BEREAVEMENT",
 "UNPAID_LEAVE","COMP_TIME_USED","JURY_DUTY_CIVIC"]);
export async function GET(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-concept-read",100]
 });
 if("error" in a)return a.error;
 const packetId=u.searchParams.get("packetId");
 if(packetId&&!isUuid(packetId))return json({error:"INVALID_PACKET"},400);
 const {data,error}=await a.admin.rpc("leave_list_payroll_concepts",{
  t:a.org,a:a.userId,p:packetId??null
 });
 return error?json({error:"LEAVE_CONCEPTS_UNAVAILABLE"},503):
  json({mapping:data,payrollAuthorized:false,exportAuthorized:false});
}
export async function POST(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const body=await readJson(req,4096);
 if(!body||typeof body.code!=="string"||typeof body.label!=="string"||
  typeof body.category!=="string"||!TYPES.has(body.category)||
  typeof body.jurisdiction!=="string"||body.code.length>32||body.label.length>120)
  return json({error:"INVALID_CONCEPT"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-concept-create",20]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_create_payroll_concept",{
  t:a.org,a:a.userId,c:body.code.trim().toUpperCase(),
  l:body.label.trim(),k:body.category,j:body.jurisdiction.trim().toUpperCase()
 });
 return error?json({error:"LEAVE_CONCEPT_CREATE_FAILED",detail:error.message.slice(0,140)},409):
  json({conceptId:data,payrollAuthorized:false},201);
}
