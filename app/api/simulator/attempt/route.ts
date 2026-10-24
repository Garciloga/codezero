import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {situationSimulatorEnabled} from '../../../../lib/situation-simulator';
import {gradeSimulation} from '../../../../lib/simulation-attempts';

/**
 * AC-04: grades a finished simulation on the server and stores it once per request id. The client
 * never sends a score; a retried or rewound run with the same request id returns the stored attempt.
 */
export async function POST(req:Request){
 if(!situationSimulatorEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('simulator:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const text=await req.text().catch(()=>null);if(text===null||text.length>2000)return new Response(null,{status:413});
 let body:{scenario?:unknown;choices?:unknown;request_id?:unknown};try{body=JSON.parse(text);}catch{return new Response(null,{status:400});}
 if(!body||typeof body!=='object'||Array.isArray(body))return new Response(null,{status:400});
 if(!isUuid(body.request_id))return new Response(null,{status:400});
 const grade=gradeSimulation(body.scenario,body.choices);if(!grade)return new Response(null,{status:400});
 const {data,error}=await createAdminSupabase().rpc('record_activity_attempt',{p_user:session.user.id,p_org:null,p_kind:'situation_sim',p_key:grade.key,p_version:grade.version,
  p_request:body.request_id,p_answers:grade.answers,p_results:grade.results,p_correct:grade.correct,p_total:grade.total}).single<{id:string;correct:number;total:number;answers:number[]}>();
 if(error||!data)return Response.json({error:'ATTEMPT_SAVE_FAILED'},{status:409});
 return Response.json({id:data.id,correct:data.correct,total:data.total,replayed:JSON.stringify(data.answers)!==JSON.stringify(grade.answers)});
}
