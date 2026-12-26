import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {SUPPORT_REVIEW_OBSERVATIONS} from '../../../../../../lib/support-evidence-review-action.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const decimal=/^[1-9][0-9]*$/;
const MAX_HISTORY=50;

// Private staff audit of a single evidence journal scan ID. Never touches Storage.
export async function GET(req:Request) {
  if(process.env.CODEZERO_ENVIRONMENT!=='sandbox' ||
     process.env.GARCILOGA_SUPPORT_OPERATOR_DESK!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_PAGES!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_REVIEWS!=='1'){
    return new Response(null,{status:404,headers});
  }
  const supabase=await createServerSupabase();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return new Response(null,{status:401,headers});
  try{await requireAdmin(user.id);}catch{
    return new Response(null,{status:404,headers});
  }
  const rate=await consumeRateLimit('support-evidence-review-history:'+user.id,30,3600);
  if(!rate.allowed) return new Response(null,{status:429,headers:{
    ...headers,'Retry-After':String(rate.retry_after_seconds)
  }});
  const ids=new URL(req.url).searchParams.getAll('scan_id');
  if(ids.length!==1||!decimal.test(ids[0])) return new Response(null,{status:400,headers});
  const scanId=Number(ids[0]);
  if(!Number.isSafeInteger(scanId)) return new Response(null,{status:400,headers});
  const {data,error,count}=await createAdminSupabase().from('support_evidence_review_events')
    .select('id,actor_id,observation,note,ticket_linked_at_review,created_at',{count:'exact'})
    .eq('scan_id',scanId).order('id',{ascending:false}).limit(MAX_HISTORY);
  if(error||!data||count==null) return new Response(null,{status:503,headers});
  if(data.some(event=>!Number.isSafeInteger(event.id)||event.id<=0 ||
      typeof event.actor_id!=='string' ||
      !SUPPORT_REVIEW_OBSERVATIONS.includes(event.observation) ||
      typeof event.note!=='string'||event.note.length>800 ||
      typeof event.ticket_linked_at_review!=='boolean' ||
      typeof event.created_at!=='string')) {
    return new Response(null,{status:503,headers});
  }
  // Actor IDs and staff notes are visible only to authorized platform staff.
  // No support attachment path, Storage metadata, customer profile or credentials.
  return Response.json({scanId,events:data,partial:count>data.length,deletionEnabled:false},
    {headers});
}
