import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {accountHref} from '../../../../../lib/crm-leads';
/** CRM-03: mark a prospect request read, or open its CRM file (marks read, then redirects). Staff only. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();if(!staff||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-crm-leads:'+staff.user.id,300,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413});}
 const action=String(form.get('action')??''),admin=createAdminSupabase();
 const ids=action==='read_all'?null:[String(form.get('id')??'')];
 if(ids&&!ids.every(isUuid))return new Response(null,{status:400});
 if(!['read','open','read_all'].includes(action))return new Response(null,{status:400});
 let targets=ids;
 if(!targets){const r=await admin.from('crm_lead_intakes').select('id').order('created_at',{ascending:false}).limit(200);if(r.error)return new Response(null,{status:503});targets=(r.data??[]).map(x=>x.id as string);}
 for(const id of targets){const r=await admin.rpc('crm_lead_mark_read',{p_actor:staff.user.id,p_intake:id});if(r.error)return new Response(null,{status:503});}
 if(action==='open'){
  const r=await admin.from('crm_lead_intakes').select('account_id').eq('id',targets[0]).maybeSingle();
  if(r.error||!r.data)return new Response(null,{status:404});
  return NextResponse.redirect(new URL(accountHref(r.data.account_id),req.url),303);
 }
 return NextResponse.redirect(new URL('/admin/crm/solicitudes?filtro='+String(form.get('filtro')??'pendientes').replace(/[^a-z]/g,''),req.url),303);
}
