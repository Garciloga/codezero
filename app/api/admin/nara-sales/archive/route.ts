import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid} from '../../../../../lib/workspace-sandbox';

export const runtime='nodejs';
/** Owner-only reversible archive: no CRM account/contact changes and no outreach. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('nara-sales-archive:'+staff.user.id,120,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;
 try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413});}
 const id=String(form.get('account_id')??'');
 const action=String(form.get('action')??'');
 if(!isUuid(id)||!['archive','restore'].includes(action))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('crm_outbound_set_archived',{p_actor:staff.user.id,p_account:id,p_archived:action==='archive'});
 if(error)return new Response(null,{status:503});
 if(data!==true)return new Response(null,{status:404});
 const vista=String(form.get('vista')??'');
 const filtro=String(form.get('filtro')??'');
 const params=new URLSearchParams({vista:vista==='archivadas'?'archivadas':'activas'});
 if(['todos','prioritarios','con_nombre','pendientes','direccion','rh','operaciones','sin_candidato'].includes(filtro))params.set('filtro',filtro);
 return NextResponse.redirect(new URL('/admin/nara-sales?'+params.toString(),req.url),303);
}
