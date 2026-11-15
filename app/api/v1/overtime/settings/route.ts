import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
import {isMissingColumn} from "../../../../../lib/time-tracking/overtime-metrics";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const MAX=10080;
const safeStages=(v:unknown,allowNull=false):v is string[]|null=>{
 if(allowNull&&v===null)return true;
 return Array.isArray(v)&&v.length<=3&&(!allowNull||v.length>=1)&&
  v.every(x=>typeof x==="string"&&
   (x==="DIRECT_MANAGER"||x==="HR_ADMIN"||
    (/^USER:[0-9a-fA-F-]{36}$/.test(x)&&isUuid(x.slice(5)))))&&new Set(v).size===v.length;
};
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),
  {mutating:false,need:"admin",rate:["overtime-settings-read",100]});
 if("error" in a)return a.error;
 let {data,error}=await a.admin.from("tt_approval_settings")
  .select("overtime_stages,leave_stages,weekly_overtime_limit_minutes,weekly_overtime_limit_source,warning_percent")
  .eq("organization_id",a.org).maybeSingle();
 if(isMissingColumn(error))({data,error}=await a.admin.from("tt_approval_settings")
  .select("overtime_stages,leave_stages,weekly_overtime_limit_minutes,warning_percent")
  .eq("organization_id",a.org).maybeSingle());
 return error?json({error:"OVERTIME_SETTINGS_UNAVAILABLE"},503):
  json({settings:data??{overtime_stages:["HR_ADMIN"],leave_stages:null,weekly_overtime_limit_minutes:540,weekly_overtime_limit_source:"LEGAL_SCHEDULE",warning_percent:80}});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!safeStages(b.overtimeStages)||!safeStages(b.leaveStages,true)||
  typeof b.weeklyLimitMinutes!=="number"||!Number.isInteger(b.weeklyLimitMinutes)||Number(b.weeklyLimitMinutes)<0||Number(b.weeklyLimitMinutes)>MAX||
  (b.weeklyLimitSource!==undefined&&b.weeklyLimitSource!=="LEGAL_SCHEDULE"&&b.weeklyLimitSource!=="ORG_OVERRIDE")||
  typeof b.warningPercent!=="number"||!Number.isInteger(b.warningPercent)||Number(b.warningPercent)<50||Number(b.warningPercent)>99)
  return json({error:"OVERTIME_SETTINGS_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["overtime-settings-save",20]});
 if("error" in a)return a.error;
 const stages=[...(b.overtimeStages as string[]),...((b.leaveStages??[]) as string[])];
 const ids=[...new Set(stages.filter(v=>v.startsWith("USER:")).map(v=>v.slice(5)))];
 if(ids.length){
  const {data:members,error}=await a.admin.from("organization_memberships")
   .select("user_id,role,active").eq("organization_id",a.org).in("user_id",ids);
  if(error||ids.some(id=>!members?.some(m=>m.user_id===id&&m.active&&
   ["owner","admin","manager","supervisor"].includes(m.role))))
   return json({error:"OVERTIME_APPROVER_NOT_ACTIVE_MANAGER"},400);
 }
 const row={
  organization_id:a.org,overtime_stages:b.overtimeStages,leave_stages:b.leaveStages,
  weekly_overtime_limit_minutes:b.weeklyLimitMinutes,warning_percent:b.warningPercent,
  updated_at:new Date().toISOString()
 };
 let {error}=await a.admin.from("tt_approval_settings").upsert(
  {...row,weekly_overtime_limit_source:b.weeklyLimitSource??"ORG_OVERRIDE"},{onConflict:"organization_id"});
 // Migración aún no aplicada: guardar sin la columna nueva (el tope sigue el calendario legal).
 if(isMissingColumn(error))({error}=await a.admin.from("tt_approval_settings").upsert(row,{onConflict:"organization_id"}));
 return error?json({error:"OVERTIME_SETTINGS_SAVE_FAILED"},409):json({ok:true});
}
