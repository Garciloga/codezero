import {createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase, requireAdmin} from '../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {reviewSupportEvidenceJournal, SUPPORT_EVIDENCE_REVIEW_LIMIT} from '../../../../../lib/support-evidence-journal.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const privateHeaders = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

export async function GET() {
  if (process.env.CODEZERO_ENVIRONMENT !== 'sandbox' ||
      process.env.GARCILOGA_SUPPORT_OPERATOR_DESK !== '1' ||
      process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL !== '1') {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  const supabase = await createServerSupabase();
  const {data:{user},error:sessionError} = await supabase.auth.getUser();
  if (sessionError || !user) return new Response(null,{status:401,headers:privateHeaders});
  try {await requireAdmin(user.id);} catch {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  const rate = await consumeRateLimit('support-evidence-review:'+user.id,10,3600);
  if (!rate.allowed) return new Response(null,{status:429,headers:{
    ...privateHeaders,'Retry-After':String(rate.retry_after_seconds)
  }});

  // Platform staff diagnostic only. No Storage list, downloads or deletions.
  // Only uploads after journal activation are included in the sample.
  const admin = createAdminSupabase();
  const {data:rows,error:journalError,count} = await admin.from('support_evidence_upload_journal')
    .select('owner_id,evidence_id,storage_path,sha256,created_at',{count:'exact'})
    .order('created_at',{ascending:true}).limit(SUPPORT_EVIDENCE_REVIEW_LIMIT);
  if (journalError) return new Response(null,{status:503,headers:privateHeaders});
  const paths = (rows ?? []).map(row=>row.storage_path);
  let referencedPaths:string[] = [];
  if (paths.length) {
    const {data:references,error:referenceError,count:referenceCount} = await admin.from('support_tickets')
      .select('evidence_path',{count:'exact'}).in('evidence_path',paths).limit(1001);
    // Supabase/PostgREST may truncate results. Never infer that an object is unlinked
    // unless every matching ticket reference was actually returned.
    if (referenceError || referenceCount === null || referenceCount === undefined ||
        referenceCount !== (references?.length ?? 0)) {
      return new Response(null,{status:503,headers:privateHeaders});
    }
    referencedPaths = [...new Set((references ?? []).map(row=>row.evidence_path)
      .filter((p):p is string=>typeof p==='string'))];
  }
  try {
    const review = reviewSupportEvidenceJournal(rows ?? [],referencedPaths,new Date().toISOString());
    // Explicit allowlist: never serialize owner IDs, file paths or hashes.
    return Response.json({scanned:review.scanned,linked:review.linked,
      gracePeriod:review.gracePeriod,reviewUnlinked:review.reviewUnlinked,
      partial:(count ?? 0)>SUPPORT_EVIDENCE_REVIEW_LIMIT,
      scope:'registered_support_uploads_only',
      note:'Registros sin vinculo requieren revision manual; no se comprueba Storage ni se autoriza eliminar archivos.',
      deletionEnabled:false
    },{headers:privateHeaders});
  } catch {
    return new Response(null,{status:503,headers:privateHeaders});
  }
}
