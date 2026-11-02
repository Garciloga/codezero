import {operationsEnabled} from '../../../../../lib/operations-feature';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireAdmin,createAdminSupabase} from '../../../../../lib/admin';
import {supportSession} from '../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {CRM_LOST_REASONS,isCrmStage,crmCanMove,type CrmStage} from '../../../../../lib/crm';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const dateOk=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export async function POST(req:Request){
 if(!operationsEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();
 if(!user||await supportSession())return new Response(null,{status:403});
 try{if((await requireAdmin(user.id)).role!=='owner')return new Response(null,{status:403});}
 catch{return new Response(null,{status:403});}
 const rate=await consumeRateLimit('owner-crm-actions:'+user.id,60,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,6000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const value=(key:string)=>String(form.get(key)??'').trim();
 const id=value('account_id'),action=value('action');
 if(!uuid.test(id))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:account,error:readError}=await admin.from('crm_accounts')
 .select('id,stage').eq('id',id).maybeSingle();
 if(readError)return new Response(null,{status:503});
 if(!account||!isCrmStage(account.stage))return new Response(null,{status:404});
 let error:unknown=null;
 if(action==='note'){
  const body=value('body'),next=value('next_step'),when=value('next_step_at');
  if(body.length>2000||next.length>300||(!body&&!next)||when&&!dateOk(when))return new Response(null,{status:400});
  if(account.stage==='won'||account.stage==='lost')return new Response(null,{status:409});
  const result=await admin.rpc('crm_add_note',{
   p_actor:user.id,p_account:id,p_body:body,
   p_next_step:next||null,p_next_at:when?new Date(when+'T12:00:00Z').toISOString():null,
  });
  error=result.error;
 }else if(action==='move'){
  const stage=value('stage'),reason=value('lost_reason'),organization=value('organization_id'),note=value('note');
  if(!isCrmStage(stage)||!crmCanMove(account.stage as CrmStage,stage)||
     note.length>2000||(stage==='lost'&&!(CRM_LOST_REASONS as readonly string[]).includes(reason))||
     organization&&!uuid.test(organization))return new Response(null,{status:400});
  const result=await admin.rpc('crm_move_stage',{
   p_actor:user.id,p_account:id,p_stage:stage,
   p_lost_reason:stage==='lost'?reason:null,
   p_organization:stage==='won'&&organization?organization:null,
   p_note:note,
  });
  error=result.error;
 }else return new Response(null,{status:400});
 const url=new URL('/admin/direccion/clientes/'+id,req.url);
 url.searchParams.set('result',error?'failed':'saved');
 return Response.redirect(url,303);
}
