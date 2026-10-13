import {NextResponse} from "next/server";
import {workspaceUser} from "../../../../lib/workspace-server";
import {workspaceSandboxEnabled,trustedWorkspaceMutation,isUuid} from "../../../../lib/workspace-sandbox";
import {boundedForm} from "../../../../lib/bounded-form";
import {createAdminSupabase} from "../../../../lib/admin";
import {draftCourseAssignmentsEnabled,validDraftAssignment} from "../../../../lib/draft-course-assignment-policy";
import {consumeRateLimit} from "../../../../lib/rate-limit";

const manageRoles=new Set(["owner","admin","manager","supervisor"]);
type LedgerEntry={
 assignment_id:string;user_id:string;display_name:string;team_id:string|null;team_name:string|null;
 course_key:string;competency:string;emphasis:string;due_at:string;status:string;
 created_at:string;updated_at:string;submitted_phases:number;approved_phases:number;changes_requested_phases:number;
};
function escapeCsv(value:unknown){
 let text=String(value??"").replace(/[\r\n]+/g," ");
 // Prevent spreadsheet formula evaluation in employee / team names.
 if(/^\s*[=+\-@]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}
function redirectResult(req:Request,org:string,outcome:string){
 return NextResponse.redirect(new URL("/teams/"+org+"/assign?draft_assignment="+outcome,process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}
export async function POST(req:Request){
 if(!workspaceSandboxEnabled()||!draftCourseAssignmentsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const ctx=await workspaceUser();if(!ctx)return new Response(null,{status:401});
 const rate=await consumeRateLimit("course-assign:"+ctx.user.id,10,600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4096);}catch{return new Response(null,{status:413});}
 const org=String(form.get("organization_id")??"");
 if(!isUuid(org))return new Response(null,{status:400});
 const {data:own,error:err}=await ctx.supabase.from("organization_memberships").select("role")
  .eq("organization_id",org).eq("user_id",ctx.user.id).eq("active",true).maybeSingle();
 if(err||!own||!manageRoles.has(own.role))return new Response(null,{status:403});
 const admin=createAdminSupabase();
 const action=String(form.get("action")??"assign");
 if(action==="revoke"){
  const assignment=String(form.get("assignment_id")??"");
  if(!isUuid(assignment))return new Response(null,{status:400});
  const {data,error}=await admin.rpc("revoke_draft_course_assignment",
   {p_org:org,p_actor:ctx.user.id,p_assignment:assignment});
  if(error||data===null)return new Response(null,{status:403});
  return redirectResult(req,org,data?"revoked":"unchanged");
 }
 if(action!=="assign")return new Response(null,{status:400});
 const target=String(form.get("user_id")??""),team=String(form.get("team_id")??"");
 const course=String(form.get("course_key")??""),competency=String(form.get("competency")??"");
 const emphasis=String(form.get("emphasis")??""),due=String(form.get("due_at")??"");
 if((target&&!isUuid(target))||(team&&!isUuid(team))||(!target&&!team)
   ||!validDraftAssignment({course,competency,emphasis,dueAt:due}))
  return new Response(null,{status:400});
 const {data,error}=await admin.rpc("assign_draft_learning_route",
  {p_org:org,p_actor:ctx.user.id,p_user:target||null,p_team:team||null,p_course:course,
   p_competency:competency,p_emphasis:emphasis,p_due:due});
 if(error||typeof data!=="number"||data<1)return new Response(null,{status:403});
 return redirectResult(req,org,"prepared");
}

export async function GET(req:Request){
 if(!workspaceSandboxEnabled()||!draftCourseAssignmentsEnabled())return new Response(null,{status:404});
 const url=new URL(req.url),org=url.searchParams.get("organization_id")??"";
 if(url.searchParams.get("export")!=="csv"||!isUuid(org))return new Response(null,{status:400});
 const ctx=await workspaceUser();if(!ctx)return new Response(null,{status:401});
 const rate=await consumeRateLimit("course-assign-export:"+ctx.user.id,3,600);
 if(!rate.allowed)return new Response(null,{status:429});
 const entries:LedgerEntry[]=[];
 for(let offset=0;offset<=2000;offset+=200){
  const {data,error}=await createAdminSupabase().rpc("list_draft_course_assignments",
   {p_org:org,p_actor:ctx.user.id,p_limit:200,p_offset:offset});
  if(error||!Array.isArray(data))return new Response(null,{status:403});
  if(offset===2000){
   if(data.length)return new Response("Exportación superior a 2,000 asignaciones. Solicita exportación paginada.",{status:409});
   break;
  }
  entries.push(...data as LedgerEntry[]);
  if(data.length<200)break;
 }
 const cols=["ID de asignación","ID empleado","Nombre","ID equipo","Equipo","Curso","Competencia",
  "Intensidad","Fecha objetivo","Estado","Fases enviadas","Fases aprobadas","Fases por corregir","Creado","Actualizado"];
 const lines=entries.map(a=>[
  a.assignment_id,a.user_id,a.display_name,a.team_id,a.team_name,a.course_key,a.competency,
  a.emphasis,a.due_at,a.status,a.submitted_phases,a.approved_phases,a.changes_requested_phases,
  a.created_at,a.updated_at].map(escapeCsv).join(","));
 const csv="\uFEFF"+[cols.map(escapeCsv).join(","),...lines].join("\r\n")+"\r\n";
 return new Response(csv,{status:200,headers:{
  "Content-Type":"text/csv; charset=utf-8",
  "Content-Disposition":'attachment; filename="asignaciones-borrador-'+org+'.csv"',
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff"
 }});
}
