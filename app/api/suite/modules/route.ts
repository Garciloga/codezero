import {getServerUser} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {supportSession} from '../../../../lib/support-session';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {companyContext} from '../../../../lib/company-server';
import {suiteModulesEnabled,suiteModuleAccess} from '../../../../lib/suite/modules-server';
import {parseManagedProduct,MODULE_KEY,FEATURE_KEY} from '../../../../lib/suite/modules';
export async function GET(req:Request){
 if(!suiteModulesEnabled())return new Response(null,{status:404});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401});
 const p=new URL(req.url).searchParams,feature=p.get('feature')??'',org=p.get('organization_id');
 if(!FEATURE_KEY.test(feature)||(org&&!isUuid(org)))return new Response(null,{status:400});
 return Response.json({allowed:await suiteModuleAccess(user.id,feature,org)},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(req:Request){
 if(!suiteModulesEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401});
 if(!(await consumeRateLimit('suite-modules:'+user.id,60,600)).allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,12000);}catch{return new Response(null,{status:413});}
 const get=(key:string)=>String(f.get(key)??'').trim(),action=get('action'),request=get('request_id');
 if(!isUuid(request))return new Response(null,{status:400});
 const db=createAdminSupabase();let result:{error:{message:string}|null};let target='/admin/direccion/modulos';
 if(action==='seat'){
  const org=get('organization_id'),person=get('user_id'),key=get('addon_key');
  if(!isUuid(org)||!isUuid(person)||!MODULE_KEY.test(key)||!['assign','remove'].includes(get('operation')))return new Response(null,{status:400});
  const ctx=await companyContext(org);if(!ctx?.manager)return new Response(null,{status:403});
  result=await db.rpc('suite_assign_module_seat',{p_actor:user.id,p_request:request,p_org:org,p_key:key,p_user:person,p_assign:get('operation')==='assign'});
  target='/teams/'+org+'/modules';
 }else{
  try{await requireOwner(user.id);}catch{return new Response(null,{status:403});}
  if(action==='product'){
   const product=parseManagedProduct(f);if(!product)return new Response(null,{status:400});
   result=await db.rpc('suite_save_product',{p_actor:user.id,p_request:request,p_product:product});
  }else if(action==='grant'){
   const person=get('user_id')||null,org=get('organization_id')||null,seats=Number(get('seats')),end=get('valid_until'),operation=get('operation');
   if(!MODULE_KEY.test(get('addon_key'))||Boolean(person)===Boolean(org)||(person&&!isUuid(person))||(org&&!isUuid(org))||!Number.isInteger(seats)||seats<1||seats>10000||!['grant','revoke'].includes(operation)||!get('reason')||get('reason').length>500||(operation==='grant'&&!Number.isFinite(Date.parse(end))))return new Response(null,{status:400});
   result=await db.rpc('suite_grant_module',{p_actor:user.id,p_request:request,p_key:get('addon_key'),p_user:person,p_org:org,p_seats:seats,p_until:end&&Number.isFinite(Date.parse(end))?new Date(end).toISOString():null,p_revoke:operation==='revoke',p_reason:get('reason')});
  }else if(action==='plan'){
   if(!['free','starter','pro','enterprise'].includes(get('plan'))||!MODULE_KEY.test(get('addon_key'))||!['include','remove'].includes(get('operation')))return new Response(null,{status:400});
   result=await db.rpc('suite_set_plan_module',{p_actor:user.id,p_request:request,p_plan:get('plan'),p_key:get('addon_key'),p_include:get('operation')==='include'});
  }else return new Response(null,{status:400});
 }
 const known=['EXISTING_CONTRACT_PRESERVED','ACTIVE_CONTRACTS_PRESERVED','CONTRACTED_FEATURES_IMMUTABLE','SEAT_LIMIT_REACHED','SEATS_ASSIGNED','LEGACY_PRODUCT_READ_ONLY','IDEMPOTENCY_CONFLICT'];
 const reason=known.find(code=>result.error?.message.includes(code));
 return Response.redirect(new URL(target+'?'+new URLSearchParams({result:result.error?'failed':'saved',...(reason?{reason}:{})}),req.url),303);
}
