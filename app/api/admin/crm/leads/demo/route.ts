import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {applyDemoAction,parseDemoInput} from '../../../../../../lib/organic-demo-coordination';
import {demoCalendarReady} from '../../../../../../lib/organic-demo-availability';
import {checkDemoAvailability} from '../../../../../../lib/organic-demo-availability-server';

export const runtime='nodejs';
/** Staff-only manual coordination, never sends email, creates a calendar event,
 * reserves a time, marks a payment or changes sales stage. */
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 const staff=await operationsStaff();
 if(!staff||await supportSession())return new Response(null,{status:404,headers});
 const limited=await consumeRateLimit('admin-crm-demo:'+staff.user.id,60,3600);
 if(!limited.allowed)return new Response(null,{status:429,headers});
 const ct=req.headers.get('content-type')??'';
 if(!ct.startsWith('application/x-www-form-urlencoded')&&!ct.startsWith('multipart/form-data'))
  return new Response(null,{status:415,headers});
 let form:FormData;
 try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413,headers});}
 const allowed=new Set(['id','action','timeLocal','reference','outcome','affirmed']);
 if([...form.keys()].some(key=>!allowed.has(key)||form.getAll(key).length!==1||typeof form.get(key)!=='string'))
  return new Response(null,{status:400,headers});
 const id=String(form.get('id')??'');
 if(!isUuid(id))return new Response(null,{status:400,headers});
 const input=parseDemoInput(Object.fromEntries(
  [...form.entries()].map(([k,v])=>[k,String(v)]),
 ));
 if(!input)return new Response(null,{status:400,headers});
 const admin=createAdminSupabase();
 const r=await admin.from('crm_lead_intakes')
  .select('id,channel,account_id,detail').eq('id',id).maybeSingle();
 if(r.error)return new Response(null,{status:503,headers});
 if(!r.data||r.data.channel!=='web'||!r.data.detail||r.data.detail.request_type!=='demo')
  return new Response(null,{status:404,headers});
 const deal=await admin.from('crm_accounts').select('stage').eq('id',r.data.account_id).maybeSingle();
 if(deal.error)return new Response(null,{status:503,headers});
 if(!deal.data||['won','lost'].includes(deal.data.stage))return new Response(null,{status:409,headers});
 // When a calendar is actually connected, require a fresh read-only FreeBusy
 // result before persisting the tentative slot; never infer availability from hours.
 if(input.action==='prepare'&&demoCalendarReady(process.env)){
  const check=await checkDemoAvailability(input.timeLocal);
  if(check.status==='busy')return new Response(null,{status:409,headers});
  if(check.status==='outside_policy')return new Response(null,{status:422,headers});
  if(check.status!=='available')return new Response(null,{status:503,headers});
 }
 const updatedDetail=applyDemoAction(r.data.detail,input,staff.user.id);
 if(!updatedDetail)return new Response(null,{status:409,headers});
 const updated=await admin.from('crm_lead_intakes').update({detail:updatedDetail})
  .eq('id',id).eq('detail',JSON.stringify(r.data.detail)).select('id').maybeSingle();
 if(updated.error)return new Response(null,{status:503,headers});
 if(!updated.data)return new Response(null,{status:409,headers});
 const back=new URL('/admin/crm/solicitudes?filtro=demostraciones&resultado=guardado',req.url);
 back.hash='solicitud-'+id;
 const response=NextResponse.redirect(back,303);
 response.headers.set('Cache-Control','no-store');
 return response;
}
