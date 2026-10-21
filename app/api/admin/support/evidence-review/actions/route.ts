import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm,FORM_LIMIT_BYTES} from '../../../../../../lib/bounded-form';
import {prepareSupportReviewAction} from '../../../../../../lib/support-evidence-review-action.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

export async function POST(req:Request){
  if(process.env.CODEZERO_ENVIRONMENT!=='sandbox' ||
     process.env.GARCILOGA_SUPPORT_OPERATOR_DESK!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_PAGES!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_REVIEWS!=='1') {
    return new Response(null,{status:404,headers});
  }
  if(!isTrustedBrowserRequest(req)) return Response.json({error:'INVALID_ORIGIN'},{status:403,headers});
  const supabase=await createServerSupabase();
  const {data:{user},error:sessionError}=await supabase.auth.getUser();
  if(sessionError || !user) return new Response(null,{status:401,headers});
  try{await requireAdmin(user.id);}catch{
    return new Response(null,{status:404,headers});
  }
  const rate=await consumeRateLimit('support-evidence-review-actions:'+user.id,20,3600);
  if(!rate.allowed) return new Response(null,{status:429,headers:{
    ...headers,'Retry-After':String(rate.retry_after_seconds)
  }});
  const form=await boundedForm(req,FORM_LIMIT_BYTES).catch(()=>null);
  if(!form) return Response.json({error:'INVALID_FORM'},{status:413,headers});
  const textField=(name:string)=>{
    const value=form.get(name);
    return typeof value==='string' ? value : '';
  };
  let action:ReturnType<typeof prepareSupportReviewAction>;
  try{
    action=prepareSupportReviewAction({
      scanId:textField('scan_id'),
      requestId:textField('request_id'),
      observation:textField('observation'),
      note:textField('note')
    });
  }catch{return Response.json({error:'INVALID_REVIEW_ACTION'},{status:400,headers});}
  let result;
  try{
    result=await createAdminSupabase().rpc('record_support_evidence_review',{
      p_actor:user.id,p_scan_id:action.scanId,p_request_id:action.requestId,
      p_observation:action.observation,p_note:action.note
    });
  }catch{return Response.json({error:'REVIEW_UNAVAILABLE'},{status:503,headers});}
  if(result.error){
    const message=String(result.error.message??'');
    if(message.includes('REVIEW_EVIDENCE_NOT_FOUND')) {
      return Response.json({error:'REVIEW_NOT_FOUND'},{status:404,headers});
    }
    if(message.includes('REVIEW_REQUEST_CONFLICT') ||
       message.includes('REVIEW_REFERENCE_CHANGED')) {
      return Response.json({error:'REVIEW_STALE_OR_CONFLICT'},{status:409,headers});
    }
    if(message.includes('FORBIDDEN')) return new Response(null,{status:403,headers});
    return Response.json({error:'REVIEW_UNAVAILABLE'},{status:503,headers});
  }
  if(!Number.isSafeInteger(result.data) || result.data<=0) {
    return Response.json({error:'REVIEW_UNAVAILABLE'},{status:503,headers});
  }
  // Neither the review nor this API can approve deletions or return file paths.
  return Response.json({recorded:true,reviewEventId:result.data,deletionEnabled:false},
    {status:200,headers});
}
