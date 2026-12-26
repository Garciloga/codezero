import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {findLab,gradeLabAttempt} from '../../../../lib/activity-attempts';

/** Grades a lab on the server and stores it once per request id. The client never sends a score. */
export async function POST(req:Request){
 if(!toolLabsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('tool-labs:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const text=await req.text().catch(()=>null);if(text===null||text.length>8000)return new Response(null,{status:413});
 let body:{lab?:unknown;answers?:unknown;request_id?:unknown;organization_id?:unknown};try{body=JSON.parse(text);}catch{return new Response(null,{status:400});}
 const entry=findLab(body.lab),org=body.organization_id??null;
 if(!entry||!isUuid(body.request_id)||(org!==null&&!isUuid(org)))return new Response(null,{status:400});
 const grade=gradeLabAttempt(entry,body.answers);if(!grade)return new Response(null,{status:400});
 const {data,error}=await createAdminSupabase().rpc('record_activity_attempt',{p_user:session.user.id,p_org:org,p_kind:'tool_lab',p_key:entry.lab.key,p_version:entry.version,
  p_request:body.request_id,p_answers:grade.answers,p_results:grade.results,p_correct:grade.correct,p_total:grade.total}).single<{id:string;correct:number;total:number;results:boolean[]}>();
 if(error||!data)return Response.json({error:error?.message?.includes('FORBIDDEN')?'FORBIDDEN':'ATTEMPT_SAVE_FAILED'},{status:error?.message?.includes('FORBIDDEN')?403:409});
 return Response.json({id:data.id,results:data.correct===grade.correct?grade.display:data.results,correct:data.correct,total:data.total});
}
