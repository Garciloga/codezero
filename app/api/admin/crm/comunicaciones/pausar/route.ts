import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('harkat-pause:'+staff.user.id,10,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:413});}
 const id=String(form.get('campaign_id')??'');
 const action=String(form.get('action')??'');
 if(!isUuid(id)||!['pause','resume'].includes(action))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:draft,error}=await admin.from('harkat_communication_campaigns')
  .select('id,status').eq('id',id).eq('created_by',staff.user.id).maybeSingle();
 if(error||!draft||!['queued','paused'].includes(draft.status))return new Response(null,{status:404});
 const paused=action==='pause';
 const result=await admin.rpc('harkat_set_communication_paused',{
  p_campaign:id,p_actor:staff.user.id,p_paused:paused
 });
 const code=result.error||result.data!==(paused?'paused':'queued')?'pause_failed':action;
 return NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+code,req.url),303);
}
