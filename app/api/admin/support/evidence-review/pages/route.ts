import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {createAdminSupabase, requireAdmin} from '../../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {reviewSupportEvidenceJournal} from '../../../../../../lib/support-evidence-journal.mjs';
import {parseSupportEvidenceCursor,planSupportEvidencePage,SUPPORT_EVIDENCE_PAGE_SIZE}
  from '../../../../../../lib/support-evidence-pagination.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const privateHeaders = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
const unavailable = () => new Response(null,{status:503,headers:privateHeaders});

/** A manually paged, bounded review. Never downloads, lists or deletes Storage objects. */
export async function GET(req:Request) {
  if (process.env.CODEZERO_ENVIRONMENT !== 'sandbox' ||
      process.env.GARCILOGA_SUPPORT_OPERATOR_DESK !== '1' ||
      process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL !== '1' ||
      process.env.GARCILOGA_SUPPORT_EVIDENCE_PAGES !== '1') {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  const supabase=await createServerSupabase();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if (authError || !user) return new Response(null,{status:401,headers:privateHeaders});
  try {await requireAdmin(user.id);} catch {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  const rate=await consumeRateLimit('support-evidence-pages:'+user.id,30,3600);
  if (!rate.allowed) return new Response(null,{status:429,headers:{
    ...privateHeaders,'Retry-After':String(rate.retry_after_seconds)
  }});
  const url=new URL(req.url);
  if (url.searchParams.getAll('cursor').length>1) {
    return new Response(null,{status:400,headers:privateHeaders});
  }
  let cursor:ReturnType<typeof parseSupportEvidenceCursor>;
  try {cursor=parseSupportEvidenceCursor(url.searchParams.get('cursor'));}
  catch {return new Response(null,{status:400,headers:privateHeaders});}
  const admin=createAdminSupabase();
  let snapshot=cursor.snapshot;
  if (snapshot===null) {
    const {data:latest,error:latestError}=await admin.from('support_evidence_upload_journal')
      .select('scan_id').order('scan_id',{ascending:false}).limit(1).maybeSingle();
    if (latestError) return unavailable();
    snapshot=latest?.scan_id??0;
  }
  if (typeof snapshot!=='number' || !Number.isSafeInteger(snapshot) || snapshot<0) return unavailable();
  if (snapshot===0) return Response.json({scanned:0,linked:0,gracePeriod:0,
    reviewUnlinked:0,hasMore:false,nextCursor:null,deletionEnabled:false},
    {headers:privateHeaders});
  const {data:rows,error:readError,count:remainingCount}=await admin.from('support_evidence_upload_journal')
    .select('scan_id,owner_id,evidence_id,storage_path,sha256,created_at',{count:'exact'})
    .gt('scan_id',cursor.after).lte('scan_id',snapshot)
    .order('scan_id',{ascending:true}).limit(SUPPORT_EVIDENCE_PAGE_SIZE+1);
  // A backend row cap can silently truncate even an explicit limit(101).
  // Exact suffix counts distinguish a complete last page from truncation.
  if (readError || !rows || typeof remainingCount!=='number' || !Number.isSafeInteger(remainingCount) ||
      remainingCount<rows.length ||
      (remainingCount>SUPPORT_EVIDENCE_PAGE_SIZE && rows.length<=SUPPORT_EVIDENCE_PAGE_SIZE) ||
      (remainingCount<=SUPPORT_EVIDENCE_PAGE_SIZE && rows.length!==remainingCount)) {
    return unavailable();
  }
  try {
    const {page,hasMore,nextCursor}=planSupportEvidencePage(rows,snapshot,cursor.after);
    const paths=page.map(row=>row.storage_path);
    let refs:string[]=[];
    if (paths.length) {
      const {data:matched,error:referenceError,count:referenceCount} = await admin.from('support_tickets')
        .select('evidence_path',{count:'exact'}).in('evidence_path',paths).limit(1001);
      if (referenceError || referenceCount==null || !matched ||
          referenceCount!==matched.length) return unavailable();
      refs=[...new Set(matched.map(row=>row.evidence_path)
        .filter((path):path is string=>typeof path==='string'))];
    }
    const review=reviewSupportEvidenceJournal(page,refs,new Date().toISOString());
    return Response.json({scanned:review.scanned,linked:review.linked,
      gracePeriod:review.gracePeriod,reviewUnlinked:review.reviewUnlinked,
      hasMore,nextCursor,deletionEnabled:false,scope:'support_journal_snapshot_page',
      note:'Vista parcial: reejecutar desde el inicio ante cambios concurrentes. Ningún registro autoriza borrado.'},
      {headers:privateHeaders});
  } catch {return unavailable();}
}
