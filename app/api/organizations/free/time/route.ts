import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../../lib/workspace-sandbox';

const ERRORS=[
 'ALREADY_CLOCKED_IN','NOT_CLOCKED_IN','BREAK_ALREADY_STARTED','BREAK_NOT_STARTED',
 'INVALID_ACTION','REQUEST_REUSED','NOTE_TOO_LONG','FREE_ORG_INACTIVE',
 'INVALID_TIME_OFF','TIME_OFF_OVERLAP','INVALID_DECISION','REQUEST_UNAVAILABLE',
 'FORBIDDEN'
] as const;
const errCode=(message?:string)=>ERRORS.find(x=>message?.includes(x))??'FAILED';
function back(req:Request,org:string,result:string){
 const url=new URL('/organizations/free/'+org+'/work',req.url);
 url.searchParams.set('result',result);
 return NextResponse.redirect(url,303);
}
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();
 if(!session)return new Response(null,{status:401});
 if(!(await consumeRateLimit('free-time:'+session.user.id,20,600)).allowed)
  return new Response('RATE_LIMITED',{status:429});
 let data:FormData;
 try{data=await boundedForm(req,2500);}catch{return new Response(null,{status:400});}
 const org=String(data.get('organization_id')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const action=String(data.get('action')??'');
 const db=createAdminSupabase();
 try{
  if(['clock_in','break_start','break_end','clock_out'].includes(action)){
   const request=String(data.get('request_id')??'');
   if(!isUuid(request))return new Response(null,{status:400});
   const note=String(data.get('note')??'').trim();
   if(note.length>300)return back(req,org,'NOTE_TOO_LONG');
   const r=await db.rpc('free_time_clock',{
    p_actor:session.user.id,p_org:org,p_action:action,p_request:request,p_note:note
   });
   const result=r.error?errCode(r.error.message):'CLOCK_SAVED';
   // Home widget requests JSON. The classic form keeps the existing redirect.
   // In both cases the SAME service-only RPC verifies active membership, time
   // transitions and idempotency. Never return other members' sessions.
   if(req.headers.get('accept')?.includes('application/json'))
    return NextResponse.json({ok:!r.error,code:result,session:r.error?null:r.data},
     {status:r.error?409:200,headers:{'Cache-Control':'private, no-store'}});
   return back(req,org,result);
  }
  if(action==='request_leave'){
   const start=String(data.get('starts_on')??'');
   const end=String(data.get('ends_on')??'');
   const category=String(data.get('category')??'');
   const note=String(data.get('note')??'').trim();
   if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)
     ||!['vacation','personal','other'].includes(category)||note.length>300)
    return back(req,org,'INVALID_TIME_OFF');
   const r=await db.rpc('free_time_off_create',{
    p_actor:session.user.id,p_org:org,p_category:category,p_start:start,p_end:end,p_note:note
   });
   return back(req,org,r.error?errCode(r.error.message):'LEAVE_CREATED');
  }
  if(action==='decide_leave'){
   const id=String(data.get('leave_id')??''),decision=String(data.get('decision')??'');
   if(!isUuid(id)||!['approved','rejected'].includes(decision))
    return new Response(null,{status:400});
   const r=await db.rpc('free_time_off_decide',{
    p_actor:session.user.id,p_org:org,p_request:id,p_decision:decision
   });
   return back(req,org,r.error?errCode(r.error.message):'LEAVE_DECIDED');
  }
  return new Response(null,{status:400});
 }catch{return back(req,org,'FAILED');}
}
