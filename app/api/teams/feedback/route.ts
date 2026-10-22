import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {parseFeedbackAnswer,parseFeedbackStart} from '../../../../lib/feedback-mentoring';

const KNOWN=['ALREADY_OPEN','NO_MANAGER','REVIEWERS_REQUIRED','INVALID_REVIEWER','INVALID_REQUEST','CLOSED','NOT_INVITED','INVALID_PERSON','INVALID_ROLE','ENDED','FORBIDDEN'];
/** B3.6: feedback and internal mentoring. Identity always comes from the session; SQL enforces privacy. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('feedback:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,40000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');if(!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id;
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/feedback`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const done=(e:{message?:string}|null,ok:string)=>e?back({error:KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED'}):back({done:ok});
 const request=String(form.get('request_id')??''),pair=String(form.get('pair_id')??'');
 if(action==='start'){
  const input=parseFeedbackStart({kind:form.get('kind'),focus:form.get('focus'),days:form.get('days'),reviewers:form.getAll('reviewer')});
  if(!input)return back({error:'INVALID_REQUEST'});
  const {error}=await admin.rpc('start_feedback',{p_org:org,p_actor:actor,p_kind:input.kind,p_focus:input.focus,p_reviewers:input.reviewers,p_days:input.days});return done(error,'start');
 }
 if(action==='answer'||action==='decline'){
  if(!isUuid(request))return new Response(null,{status:400});
  const a=action==='answer'?parseFeedbackAnswer({strengths:form.get('strengths'),improve:form.get('improve'),example:form.get('example')}):{strengths:'',improve:'',example:''};
  if(!a)return back({error:'INVALID_ANSWER'});
  const {error}=await admin.rpc('submit_feedback',{p_org:org,p_actor:actor,p_request:request,p_strengths:a.strengths,p_improve:a.improve,p_example:a.example,p_decline:action==='decline'});return done(error,action);
 }
 if(action==='share'||action==='unshare'||action==='close'){
  if(!isUuid(request))return new Response(null,{status:400});
  const {error}=await admin.rpc('update_feedback_request',{p_org:org,p_actor:actor,p_request:request,p_share:action==='close'?null:action==='share',p_close:action==='close'});return done(error,action);
 }
 if(action==='propose'){
  const other=String(form.get('other_id')??''),role=String(form.get('role')??''),goal=String(form.get('goal')??'').trim();
  if(!isUuid(other)||goal.length<10||goal.length>1000)return back({error:'INVALID_PAIR'});
  const {error}=await admin.rpc('mentoring_pair_action',{p_org:org,p_actor:actor,p_action:'propose',p_pair:null,p_other:other,p_role:role,p_goal:goal});return done(error,'propose');
 }
 if(action==='accept'||action==='end'){
  if(!isUuid(pair))return new Response(null,{status:400});
  const {error}=await admin.rpc('mentoring_pair_action',{p_org:org,p_actor:actor,p_action:action,p_pair:pair,p_other:null,p_role:null,p_goal:null});return done(error,action);
 }
 return new Response(null,{status:400});
}
