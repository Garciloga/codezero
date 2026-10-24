import {NextResponse} from "next/server";
import {workspaceUser} from "../../../../lib/workspace-server";
import {workspaceSandboxEnabled,trustedWorkspaceMutation,isUuid} from "../../../../lib/workspace-sandbox";
import {draftCourseAssignmentsEnabled} from "../../../../lib/draft-course-assignment-policy";
import {boundedForm} from "../../../../lib/bounded-form";
import {createAdminSupabase} from "../../../../lib/admin";
import {consumeRateLimit} from "../../../../lib/rate-limit";

export async function POST(req:Request){
 if(!workspaceSandboxEnabled()||!draftCourseAssignmentsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const ctx=await workspaceUser();if(!ctx)return new Response(null,{status:401});
 const rate=await consumeRateLimit("draft-unit-review:"+ctx.user.id,20,600);
 if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,6000);}catch{return new Response(null,{status:413});}
 const assignment=String(f.get("assignment_id")??""),unit=String(f.get("unit_id")??"");
 const scoreKeys=["accuracy","analysis","calculation","ethics","deliverable"] as const;
 const values=scoreKeys.map(k=>Number(f.get("score_"+k)));
 const critical=f.get("critical_error")==="on",feedback=String(f.get("feedback")??"").trim();
 if(!isUuid(assignment)||!/^[a-z0-9_-]{3,80}$/.test(unit)||values.some(n=>!Number.isInteger(n)||n<0||n>4)||feedback.length<40||feedback.length>3000)
  return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc("review_draft_course_unit",{
  p_actor:ctx.user.id,p_assignment:assignment,p_unit:unit,
  p_accuracy:values[0],p_analysis:values[1],p_calculation:values[2],p_ethics:values[3],p_deliverable:values[4],
  p_critical_error:critical,p_feedback:feedback
 });
 if(error||!data)return Response.json({error:"DRAFT_UNIT_REVIEW_NOT_ACCEPTED",message:"Revisa alcance, unidad completa y estado de las entregas."},{status:409});
 const {data:entry}=await admin.from("organization_course_assignment_drafts").select("organization_id,user_id").eq("id",assignment).maybeSingle();
 if(!entry||!isUuid(entry.organization_id)||!isUuid(entry.user_id))return new Response(null,{status:503});
 return NextResponse.redirect(new URL("/teams/"+entry.organization_id+"/person/"+entry.user_id+"?unit_review="+data,process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}
