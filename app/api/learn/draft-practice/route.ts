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
 const rate=await consumeRateLimit("draft-practice:"+ctx.user.id,30,600);
 if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,14000);}catch{return new Response(null,{status:413});}
 const assignment=String(f.get("assignment_id")??""),practice=String(f.get("practice_id")??"");
 const answer=String(f.get("answer")??"").trim(),evidence=String(f.get("evidence_reference")??"").trim();
 if(!isUuid(assignment)||!/^[a-z0-9_-]{3,90}$/.test(practice)||answer.length<400||answer.length>12000||evidence.length<8||evidence.length>300)
  return new Response(null,{status:400});
 const {data,error}=await createAdminSupabase().rpc("submit_draft_course_practice",{
  p_actor:ctx.user.id,p_assignment:assignment,p_practice:practice,p_answer:answer,p_evidence_reference:evidence
 });
 if(error||!data)return Response.json({error:"DRAFT_PRACTICE_NOT_ACCEPTED",message:"Verifica asignación, secuencia, extensión mínima y estado de revisión."},{status:409});
 return NextResponse.redirect(new URL("/learn/draft-practice?submitted=1",process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}
