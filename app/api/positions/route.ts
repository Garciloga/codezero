import {boundedForm} from '../../../lib/bounded-form';
import {roleTrainingEnabled,roleTrainingSession} from '../../../lib/role-training-server';
import {trustedWorkspaceMutation,isUuid} from '../../../lib/workspace-sandbox';
import {createAdminSupabase} from '../../../lib/admin';
import {positionItem,positionGrade,positionProgram} from '../../../lib/position-curriculum';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {assignedPositionAccess} from '../../../lib/p0/assigned-position-access.mjs';
import {positionLockEnabled} from '../../../lib/p0/position-lock-server';
export async function POST(req:Request){
 if(!roleTrainingEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req))return new Response(null,{status:403});
 const session=await roleTrainingSession();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('position:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,60000);}catch{return new Response(null,{status:413});}
 const org=String(f.get('organization_id')??'')||null;if(org&&!isUuid(org))return new Response(null,{status:400});
 if(!org&&positionLockEnabled()){
  const {data:teams,error:teamsError}=await session.supabase.from('organization_memberships')
   .select('organization_id').eq('user_id',session.user.id).eq('active',true)
   .or('role.eq.learner,learning_position_key.not.is.null').limit(1);
  if(teamsError||teams?.length)return Response.json({error:'ORGANIZATION_POSITION_REQUIRED'},{status:403});
 }
 const admin=createAdminSupabase(),action=f.get('action');let result='saved',attempt='';
 // Never trust form position or org membership: fetch membership for the authenticated actor.
 let assignedPosition:string|null=null;
 if(org&&positionLockEnabled()){
  const {data:membership,error:membershipError}=await session.supabase.from('organization_memberships')
   .select('user_id,organization_id,active,learning_position_key')
   .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
  if(membershipError||!membership)return new Response(null,{status:403});
  const policy=assignedPositionAccess({organizationId:org,userId:session.user.id,membership,positionKey:membership.learning_position_key});
  if(!policy.authorized)return new Response(null,{status:403});
  assignedPosition=policy.positionKey;
 }
 if(action==='position'){
  // Assigned employees cannot change their own company-assigned role.
  if(assignedPosition)return new Response(null,{status:403});
  const program=positionProgram(String(f.get('position')??''));if(!program)return new Response(null,{status:400});
  const {error}=await admin.rpc('set_training_position',{p_actor:session.user.id,p_user:session.user.id,p_org:org,p_position:program.key});if(error)result='blocked';
 }else if(action==='submit'){
  const item=positionItem(String(f.get('item')??'')),id=f.get('request_id');if(!item||!isUuid(id))return new Response(null,{status:400});
  if(assignedPosition&&item.position!==assignedPosition)return new Response(null,{status:403});
  const answers=item.decisions.map((_,i)=>{const v=f.get('q_'+i);return typeof v==='string'&&/^[0-9]$/.test(v)?Number(v):NaN;});
  try{positionGrade(item,answers);}catch{return new Response(null,{status:400});}
  const draft=String(f.get('draft')??'').trim(),assistance=String(f.get('assistance')??'guided');if(draft.length>24000||!['guided','independent'].includes(assistance)||(!['exam','diagnostic'].includes(item.type)&&draft.length<(item.type==='project'?300:120)))return new Response(null,{status:400});
  const {data,error}=await admin.rpc('submit_position_practice',{p_actor:session.user.id,p_activity_key:item.key,p_request:id,p_org:org,p_draft:draft,p_answers:answers,p_assistance:assistance});
  result=error?'blocked':String(data);attempt=error||result==='limit'?'':'&attempt='+id;
  return Response.redirect(new URL('/positions?item='+item.key+'&result='+result+attempt+(org?'&organization_id='+org:''),req.url),303);
 }else return new Response(null,{status:400});
 return Response.redirect(new URL('/positions?result='+result+(org?'&organization_id='+org:''),req.url),303);
}
