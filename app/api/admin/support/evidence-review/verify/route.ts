import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {SUPPORT_EVIDENCE_BUCKET} from '../../../../../../lib/support-evidence';
import {reviewSupportEvidenceJournal,SUPPORT_EVIDENCE_REVIEW_LIMIT}
  from '../../../../../../lib/support-evidence-journal.mjs';
import {inspectSupportEvidenceStorage,MAX_SUPPORT_STORAGE_INSPECTIONS}
  from '../../../../../../lib/support-evidence-storage-inspection.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

// Read-only administrative probe. Never downloads image bodies, deletes objects,
// or promotes "unlinked" to "safe to delete". Requires separate sandbox opt-in.
export async function GET(){
  if(process.env.CODEZERO_ENVIRONMENT!=='sandbox' ||
     process.env.GARCILOGA_SUPPORT_OPERATOR_DESK!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL!=='1' ||
     process.env.GARCILOGA_SUPPORT_EVIDENCE_VERIFY!=='1') {
    return new Response(null,{status:404,headers});
  }
  const session=await createServerSupabase();
  const {data:{user},error:authError}=await session.auth.getUser();
  if(authError||!user) return new Response(null,{status:401,headers});
  try{await requireAdmin(user.id);}catch{
    return new Response(null,{status:404,headers});
  }
  const throttle=await consumeRateLimit('support-evidence-verify:'+user.id,3,3600);
  if(!throttle.allowed) return new Response(null,{status:429,headers:{
    ...headers,'Retry-After':String(throttle.retry_after_seconds)
  }});
  const admin=createAdminSupabase();
  const {data:rows,error:readError,count:total}=await admin.from('support_evidence_upload_journal')
    .select('owner_id,evidence_id,storage_path,sha256,created_at',{count:'exact'})
    .order('created_at',{ascending:true}).limit(SUPPORT_EVIDENCE_REVIEW_LIMIT);
  if(readError||total==null||!rows) return new Response(null,{status:503,headers});
  const paths=rows.map(row=>row.storage_path);
  let refs:string[]=[];
  if(paths.length){
    const {data:matched,error:ticketError,count:matchCount}=await admin.from('support_tickets')
      .select('evidence_path',{count:'exact'}).in('evidence_path',paths).limit(1001);
    // Partial references could falsely label an in-use image "unlinked".
    if(ticketError||matchCount==null||!matched||matchCount!==matched.length){
      return new Response(null,{status:503,headers});
    }
    refs=[...new Set(matched.map(row=>row.evidence_path)
      .filter((path):path is string=>typeof path==='string'))];
  }
  try{
    const review=reviewSupportEvidenceJournal(rows,refs,new Date().toISOString());
    const candidates=review.pathsForManualReview.slice(0,MAX_SUPPORT_STORAGE_INSPECTIONS);
    // .info() is a metadata read in storage-js 2.x, not a download or listing.
    const store=admin.storage.from(SUPPORT_EVIDENCE_BUCKET);
    const inspected=await inspectSupportEvidenceStorage(candidates,path=>store.info(path));
    return Response.json({
      journalScanned:review.scanned,
      candidateCount:review.reviewUnlinked,
      presentWebp:inspected.presentWebp,
      presentNonconforming:inspected.presentNonconforming,
      unverified:inspected.unverified,
      inspected:inspected.inspected,
      partial:(total>rows.length || review.reviewUnlinked>inspected.inspected),
      scope:'support_registered_unlinked_uploads_only',
      note:'Solo metadatos; posibles cambios concurrentes. Ningún resultado autoriza eliminar un archivo.',
      deletionEnabled:false
    },{headers});
  }catch{
    return new Response(null,{status:503,headers});
  }
}
