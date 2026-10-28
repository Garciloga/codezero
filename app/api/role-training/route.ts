import {boundedForm} from '../../../lib/bounded-form';
import {createHash} from 'node:crypto';
import {queueNotificationEmail} from '../../../lib/notification-email-server';
import {roleTrainingEnabled,roleTrainingSession,trainingPerson} from '../../../lib/role-training-server';
import {trustedWorkspaceMutation,isUuid} from '../../../lib/workspace-sandbox';
import {createAdminSupabase} from '../../../lib/admin';
import {hasCustomerSuccessCourse} from '../../../lib/customer-success-course';
import {findTrainingActivity,gradeTrainingDecisions} from '../../../lib/role-training-content';
import {COMPETENCIES,validScores} from '../../../lib/competency-matrix';
import {PROFESSIONAL_ROUTES} from '../../../lib/professional-route-content';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {legacyOrganizationAction} from '../../../lib/p0/enterprise-action-policy.mjs';
import {positionLockEnabled} from '../../../lib/p0/position-lock-server';

export async function POST(req:Request){
 if(!roleTrainingEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req))return new Response(null,{status:403});
 const session=await roleTrainingSession();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('role-training:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,60000);}catch{return new Response(null,{status:413});}
 const action=String(f.get('action')??''),orgRaw=String(f.get('organization_id')??''),org=orgRaw||null;
 if(org&&!isUuid(org))return new Response(null,{status:400});
 // The legacy route is not scoped by enterprise position; forbid learning
 // actions for company learners, including requests without organization_id.
 if(positionLockEnabled()){
  const membershipAction=['submit','diploma','position','weekly_assign','reinforce','profile'].includes(action);
  if(!org&&membershipAction){
   const {data:companyLearners,error:learnerError}=await session.supabase
    .from('organization_memberships').select('organization_id')
    .eq('user_id',session.user.id).eq('active',true).or('role.eq.learner,learning_position_key.not.is.null').limit(1);
   if(learnerError)return Response.json({error:'MEMBERSHIP_UNAVAILABLE'},{status:503});
   if(companyLearners?.length)return Response.json({error:'ORGANIZATION_POSITION_REQUIRED'},{status:403});
  }
  if(org){
   const {data:membership,error:membershipError}=await session.supabase
    .from('organization_memberships')
    .select('user_id,organization_id,active,role,learning_position_key')
    .eq('user_id',session.user.id).eq('organization_id',org).eq('active',true).maybeSingle();
   if(membershipError||!membership)return Response.json({error:'MEMBERSHIP_REQUIRED'},{status:403});
   const target=action==='position'?String(f.get('user_id')??session.user.id):null;
   const access=legacyOrganizationAction({action,actorId:session.user.id,targetId:target,membership});
   if(!access.allowed)return Response.json({error:access.reason},{status:403});
   // General case assignments do not carry a position key; do not assign
   // them to learners through this legacy API in the sandbox.
   if(action==='weekly_assign'||action==='reinforce'){
    const targetUser=String(f.get('user_id')??'');
    if(!isUuid(targetUser))return Response.json({error:'INVALID_TARGET'},{status:400});
    const {data:targetMember,error:targetError}=await session.supabase.from('organization_memberships')
     .select('role,learning_position_key').eq('organization_id',org).eq('user_id',targetUser).eq('active',true).maybeSingle();
    if(targetError||!targetMember)return Response.json({error:'TARGET_MEMBERSHIP_REQUIRED'},{status:403});
    if(targetMember.role==='learner'||targetMember.learning_position_key)return Response.json({error:'ASSIGNED_POSITION_ROUTE_ONLY'},{status:403});
   }
  }
 }
 const admin=createAdminSupabase();let error;
 if(action==='submit'){
  const activity=findTrainingActivity(String(f.get('activity')??'')),id=f.get('request_id');
  if(!activity||!isUuid(id))return new Response(null,{status:400});
  if(activity.route!=='common'&&!hasCustomerSuccessCourse(session.profile))return new Response(null,{status:403});
  const {data:catalog,error:catalogError}=await session.supabase.from('learning_activity_catalog').select('id').eq('content_key',activity.key).eq('active',true).single();
  if(catalogError||!catalog)return new Response(null,{status:409});
  const answers=activity.decisions.map((_,i)=>{const v=f.get('decision_'+i);return typeof v==='string'&&/^[0-9]$/.test(v)?Number(v):NaN;});
  try{if(answers.length)gradeTrainingDecisions(activity,answers);}catch{return new Response(null,{status:400});}
  if(activity.kind!=='exercise'&&activity.competencies.some(k=>!f.has('score_'+k)))return new Response(null,{status:400});
  const scores=Object.fromEntries(activity.competencies.map(k=>[k,Number(f.get('score_'+k))]));
  if(activity.kind==='exercise')for(const k of activity.competencies)scores[k]=1;
  if(!validScores(scores))return new Response(null,{status:400});
  const draft=String(f.get('draft')??'').trim(),assistance=activity.kind==='exercise'?'recognition':String(f.get('assistance'));
  const reevaluation=String(f.get('reevaluation_of')??'')||null;
  if((activity.reevaluationOf&&!isUuid(reevaluation))||(!activity.reevaluationOf&&reevaluation)||draft.length>24000||!['recognition','guided','independent'].includes(assistance))return new Response(null,{status:400});
  if(reevaluation){const {data:base}=await session.supabase.from('learning_evidence_history').select('activity_key').eq('id',reevaluation).eq('user_id',session.user.id).single();if(base?.activity_key!==activity.reevaluationOf)return new Response(null,{status:400});}
  ({error}=await admin.rpc('submit_training_practice',{p_actor:session.user.id,p_activity:catalog.id,p_request:id,p_org:org,p_draft:draft,p_scores:scores,p_assistance:assistance,p_answers:answers,
   p_auto_results:answers.map((v,i)=>v===activity.decisions[i].correct?1:0),p_reevaluation:reevaluation}));
 }else if(action==='diploma'){
  const route=String(f.get('route')??'customer_success');
  if(route==='customer_success')({error}=await admin.rpc('issue_training_route_diploma',{p_user:session.user.id,p_org:org}));
  else {if(!PROFESSIONAL_ROUTES.some(r=>r.key===route))return new Response(null,{status:400});({error}=await admin.rpc('issue_professional_route_diploma',{p_user:session.user.id,p_org:org,p_route:route}));}
 }else if(action==='position'){
  const target=String(f.get('user_id')??session.user.id);
  if(!isUuid(target))return new Response(null,{status:400});
  ({error}=await admin.rpc('set_training_position',{p_actor:session.user.id,p_user:target,p_org:org,p_position:String(f.get('position'))}));
 }else if(action==='weekly_assign'){
  const target=String(f.get('user_id')??''),date=String(f.get('due_at')??''),activity=findTrainingActivity(String(f.get('activity')??''));
  if(!org||!isUuid(target)||!activity?.key.startsWith('weekly-faro-')||!/^\d{4}-\d{2}-\d{2}$/.test(date))return new Response(null,{status:400});
  const {data:catalog}=await session.supabase.from('learning_activity_catalog').select('id').eq('content_key',activity.key).eq('active',true).single();if(!catalog)return new Response(null,{status:409});
  ({error}=await admin.rpc('assign_weekly_case',{p_actor:session.user.id,p_org:org,p_user:target,p_activity:catalog.id,p_due:date+'T23:59:59-06:00'}));
 }else if(action==='reinforce'){
  const target=String(f.get('user_id')??''),date=String(f.get('due_at')??''),keys=f.getAll('units').map(String);
  if(!org||!isUuid(target)||keys.length<1||keys.length>3||new Set(keys).size!==keys.length||!/^\d{4}-\d{2}-\d{2}$/.test(date))return new Response(null,{status:400});
  const p=await trainingPerson(target,org);if(!p)return new Response(null,{status:403});
  const {data:catalog,error:catalogError}=await session.supabase.from('learning_activity_catalog').select('id,content_key').in('content_key',keys).eq('active',true);
  if(catalogError||catalog?.length!==keys.length)return new Response(null,{status:400});
  const before={observed_at:new Date().toISOString(),profile_version:p.profile?.version??null,competencies:p.summary.competencies.map(c=>({key:c.key,level:c.level,count:c.count}))};
  ({error}=await admin.rpc('assign_training_reinforcement',{p_org:org,p_actor:session.user.id,p_user:target,p_activities:catalog.map(a=>a.id),p_due:date+'T23:59:59-06:00',p_before:before}));
 }else if(action==='profile'){
  const weights=Object.fromEntries(Object.keys(COMPETENCIES).map(k=>[k,String(f.get('weight_'+k))]));
  const expected=Object.fromEntries(Object.keys(COMPETENCIES).map(k=>[k,Number(f.get('expected_'+k))]));
  ({error}=await admin.rpc('save_training_job_profile',{p_actor:session.user.id,p_position:String(f.get('position')),p_version:Number(f.get('version')),p_weights:weights,p_expected:expected}));
 }else return new Response(null,{status:400});
 if(error&&['INSUFFICIENT_REVIEWERS','FLOW_PRIORITY_CONFLICT'].some(code=>error.message?.includes(code)))return Response.json({error:'APPROVAL_CONFIG_BLOCKED',detail:'Tu manager debe ajustar la prioridad del flujo o el mínimo de revisores disponibles antes de enviar.'},{status:409});
 if(error)return Response.json({error:'TRAINING_SAVE_FAILED',detail:'Revisa permisos, fecha, rúbrica o conflicto de versión.'},{status:409});
 // Queue only after a successful, server-authorized learning assignment.
 if((action==='weekly_assign'||action==='reinforce')&&org){
  const recipient=String(f.get('user_id')??'');
  const dedupe='assignment:'+createHash('sha256').update(JSON.stringify([
   org,recipient,action,String(f.get('due_at')??''),String(f.get('activity')??''),
   f.getAll('units').map(String).sort()
  ])).digest('hex').slice(0,32);
  try{await queueNotificationEmail(recipient,'assignment',dedupe,{organizationId:org});}catch{/* optional email */}
 }
 const destination=action==='reinforce'?`/teams/${org}/person/${String(f.get('user_id'))}`:'/role-training';
 return Response.redirect(new URL(destination+'?result='+(action==='diploma'?'diploma':'saved')+(destination==='/role-training'&&org?'&organization_id='+org:'')+(destination==='/role-training'&&PROFESSIONAL_ROUTES.some(r=>r.key===f.get('route'))?'&route='+String(f.get('route')):''),req.url),303);
}
