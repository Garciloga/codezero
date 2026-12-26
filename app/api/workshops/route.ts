import {createAdminSupabase} from '../../../lib/admin';
import {workspaceUser} from '../../../lib/workspace-server';
import {isTrustedBrowserRequest} from '../../../lib/security';
import {boundedForm} from '../../../lib/bounded-form';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {isUuid} from '../../../lib/workspace-sandbox';
import {workshopsEnabled} from '../../../lib/workshops';

const KNOWN=['NOT_OPEN','ALREADY_STARTED','FULL','NOT_REGISTERED','OUTSIDE_WINDOW','INACTIVE_LEARNER'];
/** AC-08 · Alumno: inscribirse, cancelar y entregar el ejercicio. La identidad sale de la sesión. */
export async function POST(req:Request){
 if(!workshopsEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const session=await workspaceUser();if(!session)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 const rate=await consumeRateLimit('workshops:'+session.user.id,30,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const workshop=String(form.get('workshop_id')??''),action=String(form.get('action')??'');
 if(!isUuid(workshop))return Response.json({error:'INVALID_WORKSHOP'},{status:400});
 const admin=createAdminSupabase(),back=(p:Record<string,string>)=>{const u=new URL('/workshops',req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);u.hash='w-'+workshop;return Response.redirect(u,303);};
 let error:{message?:string}|null=null;
 if(action==='register'||action==='cancel')({error}=await admin.rpc('workshop_register',{p_user:session.user.id,p_workshop:workshop,p_cancel:action==='cancel'}));
 else if(action==='submit'){
  const response=String(form.get('response')??'').trim();
  if(response.length<20||response.length>6000)return back({error:'INVALID_RESPONSE'});
  ({error}=await admin.rpc('workshop_submit_exercise',{p_user:session.user.id,p_workshop:workshop,p_response:response}));
 } else return Response.json({error:'UNKNOWN_ACTION'},{status:400});
 return error?back({error:KNOWN.find(k=>error?.message?.includes(k))??'SAVE_FAILED'}):back({done:action});
}
