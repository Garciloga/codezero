import {createAdminSupabase} from '../../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../../lib/workspace-sandbox';
import {demoCalendarReady} from '../../../../../../../lib/organic-demo-availability';
import {demoAllowedActions} from '../../../../../../../lib/organic-demo-coordination';
import {checkDemoAvailability} from '../../../../../../../lib/organic-demo-availability-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
/** Staff-only availability query, with no writes or raw busy intervals in response. */
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 const staff=await operationsStaff();
 if(!staff||await supportSession())return new Response(null,{status:404,headers});
 if(!demoCalendarReady(process.env))return Response.json({status:'not_configured'},{status:503,headers});
 try{
  const limit=await consumeRateLimit('admin-demo-freebusy:'+staff.user.id,30,3600);
  if(!limit.allowed)return new Response(null,{status:429,headers});
 }catch{return new Response(null,{status:503,headers});}
 const type=req.headers.get('content-type')??'';
 if(!type.startsWith('application/x-www-form-urlencoded')&&!type.startsWith('multipart/form-data'))
  return new Response(null,{status:415,headers});
 let form:FormData;try{form=await boundedForm(req,2000);}catch{return new Response(null,{status:413,headers});}
 if([...form.keys()].some(k=>!['id','timeLocal'].includes(k)||form.getAll(k).length!==1||typeof form.get(k)!=='string'))
  return new Response(null,{status:400,headers});
 const id=String(form.get('id')??''),timeLocal=String(form.get('timeLocal')??'');
 if(!isUuid(id)||timeLocal.length!==16)return new Response(null,{status:400,headers});
 const admin=createAdminSupabase();
 const row=await admin.from('crm_lead_intakes').select('id,channel,account_id,detail').eq('id',id).maybeSingle();
 if(row.error)return new Response(null,{status:503,headers});
 if(!row.data||row.data.channel!=='web'||row.data.detail?.request_type!=='demo')
  return new Response(null,{status:404,headers});
 if(!demoAllowedActions(row.data.detail).includes('prepare'))return new Response(null,{status:409,headers});
 const account=await admin.from('crm_accounts').select('stage').eq('id',row.data.account_id).maybeSingle();
 if(account.error)return new Response(null,{status:503,headers});
 if(!account.data||['won','lost'].includes(account.data.stage))return new Response(null,{status:409,headers});
 const answer=await checkDemoAvailability(timeLocal);
 const code=answer.status==='available'||answer.status==='busy'?200:answer.status==='outside_policy'?422:503;
 return Response.json(answer,{status:code,headers});
}
