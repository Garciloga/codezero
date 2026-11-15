import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {crawlSite,discoverSitePages,readSiteResource} from '../../../../lib/nara/site-crawler.mjs';
import {extractPage,siteUrl} from '../../../../lib/nara/site-brain.mjs';
import {siteReadinessReport} from '../../../../lib/nara/site-readiness.mjs';
import {syncPublicGarcilogaUrls} from '../../../../lib/nara/site-sync-server';
import {auditSiteCoverage} from '../../../../lib/nara/site-coverage.mjs';
import {approvedSiteLearningStorage} from '../../../../lib/nara/site-storage-guard.mjs';
import {evaluateSiteQuestions,type ReviewedSiteCase} from '../../../../lib/nara/site-evaluation.mjs';
import {auditSiteTopics} from '../../../../lib/nara/site-topic-audit.mjs';
import goldenCases from '../../../../docs/nara/native-ai-golden-cases.json';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'
}});
async function owner(){
  const session=await createServerSupabase();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return null;
  try{await requireOwner(user.id);return user.id;}catch{return null;}
}

/** Owner-only coverage dashboard. Service-role data never reaches other users. */
export async function GET(){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')return respond({error:'NOT_FOUND'},404);
  const actor=await owner();
  if(!actor)return respond({error:'FORBIDDEN'},403);
  if(!approvedSiteLearningStorage())return respond({
    source:'https://garciloga.com',storageApproved:false,
    storedPages:null,freshPages:null,stalePages:null,lastCheckedAt:null,
    autoSyncEnabled:false,automationConfigured:false,fullCoverageVerified:false,
    note:'Las escrituras de Nara están limitadas a Garciloga QA en un entorno no productivo.',
    privatePagesIndexed:false,externalModelUsed:false
  });
  const db=createAdminSupabase();
  const cutoff=new Date(Date.now()-30*86400_000).toISOString();
  const [all,fresh,newest]=await Promise.all([
    db.from('nara_site_pages').select('url',{count:'exact',head:true}),
    db.from('nara_site_pages').select('url',{count:'exact',head:true}).gte('last_checked_at',cutoff),
    db.from('nara_site_pages').select('last_checked_at').order('last_checked_at',{ascending:false}).limit(1).maybeSingle()
  ]);
  if(all.error||fresh.error||newest.error)return respond({error:'STORAGE_NOT_READY'},503);
  return respond({
    source:'https://garciloga.com',storageApproved:true,storedPages:all.count??0,
    freshPages:fresh.count??0,stalePages:Math.max(0,(all.count??0)-(fresh.count??0)),
    lastCheckedAt:newest.data?.last_checked_at??null,
    privatePagesIndexed:false,externalModelUsed:false,
    autoSyncEnabled:false,
    automationConfigured:false,
    noteSchedule:'La ruta de aprendizaje está creada, pero no se ha añadido un cron a vercel.json para evitar nuevos consumos.',
    fullCoverageVerified:false,
    note:'El porcentaje de la web aprendida no se puede verificar hasta comparar el índice con el sitemap real.'
  });
}

/**
 * Owner-initiated bounded sync. Controlled list is the public sitemap,
 * NOT a user-supplied URL. Never reads authenticated pages or cookies.
 */
export async function POST(req:Request){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')return respond({error:'NOT_FOUND'},404);
  if(!trustedWorkspaceMutation(req))return respond({error:'FORBIDDEN'},403);
  const actor=await owner();
  if(!actor)return respond({error:'FORBIDDEN'},403);
  const limit=await consumeRateLimit('nara-native-site-sync:'+actor,12,600);
  if(!limit.allowed)return respond({error:'RATE_LIMITED'},429);
  let body:unknown;
  try{body=await boundedJson(req,800);}catch{return respond({error:'INVALID_BODY'},400);}
  // Only a JSON object selects an action: an array or scalar body must never
  // fall through to the default write sync.
  if(!body||typeof body!=='object'||Array.isArray(body))return respond({error:'INVALID_BODY'},400);
  const request=body as {offset?:unknown;batch?:unknown;mode?:unknown};
  // Exact string match. String(['audit']) === 'audit' would pass a coercing
  // check and then run the default write sync instead of the read-only audit.
  if(request.mode!==undefined&&(typeof request.mode!=='string'||
    !['audit','diagnostic','bootstrap','preview','documents','quality'].includes(request.mode)))
    return respond({error:'INVALID_MODE'},400);
  const offset=typeof request?.offset==='number'?request.offset:request?.offset===undefined?0:-1;
  const batch=typeof request?.batch==='number'?request.batch:request?.batch===undefined?5:-1;
  if(!Number.isSafeInteger(offset)||offset<0||offset>5000||
    !Number.isSafeInteger(batch)||batch<1||batch>5)
    return respond({error:'INVALID_BATCH'},400);

  if(request?.mode==='diagnostic'){
    // Read-only, bounded probes. Run both independently; even a missing
    // sitemap may allow a partial, owner-initiated homepage bootstrap.
    const [homepage,sitemap]=await Promise.all([
      readSiteResource('https://garciloga.com',{timeoutMs:12000})
        .then(resource=>({
          reachable:siteUrl(resource.finalUrl)==='https://garciloga.com',
          indexable:Boolean(extractPage(resource.text,'https://garciloga.com'))
        }))
        .catch(()=>({reachable:false,indexable:false})),
      discoverSitePages({strict:true,timeoutMs:12000})
        .then(urls=>({reachable:true,urlCount:urls.length}))
        .catch(()=>({reachable:false,urlCount:0}))
    ]);
    return respond({
      ...siteReadinessReport({
        homepage,sitemap,qaStorageApproved:approvedSiteLearningStorage()
      }),
      mode:'read_only_website_diagnostic'
    });
  }
  if(request?.mode==='documents'||request?.mode==='quality'){
    // Read-only owner views over the QA index. Never return page text.
    if(!approvedSiteLearningStorage())return respond({error:'QA_STORAGE_REQUIRED'},503);
    const db=createAdminSupabase();
    const staleBefore=Date.now()-30*86400_000;
    if(request.mode==='documents'){
      const rows=await db.from('nara_site_pages')
        .select('url,title,content_sha256,last_checked_at,last_changed_at')
        .order('url').limit(300);
      if(rows.error||!Array.isArray(rows.data))return respond({error:'DOCUMENTS_UNAVAILABLE'},503);
      return respond({mode:'indexed_documents',count:rows.data.length,
        documents:rows.data.map(r=>({
          url:r.url,title:r.title,hashPrefix:String(r.content_sha256).slice(0,10),
          lastCheckedAt:r.last_checked_at,lastChangedAt:r.last_changed_at,
          status:Date.parse(r.last_checked_at)>=staleBefore?'current':'obsolete'
        })),privatePagesIndexed:false});
    }
    const rows=await db.from('nara_site_pages')
      .select('url,title,page_text,last_checked_at').order('url').limit(300);
    if(rows.error||!Array.isArray(rows.data))return respond({error:'QUALITY_UNAVAILABLE'},503);
    const fresh=rows.data.filter(r=>Date.parse(r.last_checked_at)>=staleBefore);
    const pages=fresh.map(r=>({url:r.url,title:r.title,text:r.page_text,checkedAt:r.last_checked_at}));
    const report=evaluateSiteQuestions(pages,goldenCases as unknown as ReviewedSiteCase[],
      {includeUnreviewed:true});
    const topics=auditSiteTopics(pages).filter(t=>t.status==='not_documented')
      .map(t=>({id:t.id,label:t.label}));
    return respond({mode:'quality_report',documents:rows.data.length,currentDocuments:fresh.length,
      obsoleteDocuments:rows.data.length-fresh.length,
      evaluation:{...report,failures:report.failures.slice(0,20)},
      editorialGaps:topics,
      disclaimer:report.provisional?'Casos aún no revisados por una persona: métricas diagnósticas, no certificación.':'Los casos están etiquetados como revisados en el banco de pruebas; este sistema no autentica esa revisión. El porcentaje corresponde solo a las preguntas de referencia, sin garantía de precisión general.',
      externalModelUsed:false});
  }
  if(request?.mode==='preview'){
    // Read-only evidence preflight. Public URLs and metadata only; never
    // returns page text, calls Supabase storage or modifies tenant records.
    try{
      const scan=await crawlSite({
        seedUrls:['https://garciloga.com'],followLinks:true,maxPages:3,
        timeoutMs:12000
      });
      return respond({
        mode:'public_source_preview',source:'https://garciloga.com',
        visited:scan.scanned,indexable:scan.indexed,
        pages:scan.pages.map(page=>({
          url:page.url,title:page.title,characters:page.text.length
        })),
        failures:scan.failures,skipped:scan.skipped,
        stored:0,storageAttempted:false,fullCoverageVerified:false,
        note:'Inspección de lectura pública sin guardar contenido.'
      });
    }catch{
      return respond({error:'PUBLIC_PREVIEW_UNAVAILABLE',
        stored:0,storageAttempted:false},503);
    }
  }

  if(request?.mode==='bootstrap'){
    // Explicitly marked partial fallback when the live sitemap points to an
    // obsolete host. Five public linked pages maximum, never full coverage.
    try{
      const scan=await syncPublicGarcilogaUrls(['https://garciloga.com'],{
        followLinks:true,maxPages:5
      });
      return respond({
        mode:'partial_public_bootstrap',origin:'https://garciloga.com',
        visited:scan.visited,indexed:scan.indexed,
        added:scan.added,updated:scan.updated,unchanged:scan.unchanged,
        failures:scan.failures,skipped:scan.skipped,retired:scan.retired,
        coveragePercent:null,fullCoverageVerified:false,sitemapVerified:false,
        note:'Exploración parcial de enlaces públicos. No equivale a leer toda la web.'
      },scan.failures.length?207:200);
    }catch{
      return respond({error:'PUBLIC_BOOTSTRAP_FAILED',fullCoverageVerified:false},503);
    }
  }

  let discovered:string[];
  try{discovered=await discoverSitePages({strict:true,timeoutMs:12000});}
  catch{return respond({error:'SITEMAP_UNAVAILABLE',complete:false},503);}
  if(discovered.length>1000)return respond({error:'SITEMAP_TOO_LARGE',fullCoverageVerified:false},503);
  if(request?.mode==='audit'){
    if(!approvedSiteLearningStorage())return respond({error:'QA_STORAGE_REQUIRED'},503);
    const db=createAdminSupabase();
    // Bounded public metadata only. No tenant rows or page contents returned.
    const rows=await db.from('nara_site_pages')
      .select('url,last_checked_at,content_sha256').order('url').limit(1001);
    if(rows.error||!Array.isArray(rows.data)||rows.data.length>1000)
      return respond({error:'AUDIT_UNAVAILABLE',fullCoverageVerified:false},503);
    return respond({...auditSiteCoverage(discovered,rows.data,{sitemapVerified:true}),
      sourceType:'public_sitemap',privatePagesIndexed:false,externalModelUsed:false});
  }
  if(!approvedSiteLearningStorage())return respond({error:'QA_STORAGE_REQUIRED'},503);
  const selected=discovered.slice(offset,offset+batch);
  if(!selected.length)return respond({source:'https://garciloga.com',
    discovered:discovered.length,visited:0,indexed:0,failures:0,failedUrls:[],
    skipped:0,skippedUrls:[],retired:0,added:0,updated:0,unchanged:0,
    nextOffset:null,batchFinished:true,fullCoverageVerified:false});
  let scan;
  try{scan=await syncPublicGarcilogaUrls(selected,{timeoutMs:9000});}
  catch{return respond({error:'STORAGE_OR_SYNC_UNAVAILABLE',complete:false},503);}
  const nextOffset=offset+selected.length;
  return respond({
    discovered:discovered.length,visited:scan.visited,indexed:scan.indexed,
    failures:scan.failures.length,failedUrls:scan.failures.map(f=>f.url),
    skipped:scan.skipped.length,skippedUrls:scan.skipped.map(f=>f.url),
    retired:scan.retired,
    added:scan.added,updated:scan.updated,unchanged:scan.unchanged,
    nextOffset:nextOffset<discovered.length?nextOffset:null,
    batchFinished:nextOffset>=discovered.length,fullCoverageVerified:false,
    source:'https://garciloga.com',privatePagesIndexed:false,externalModelUsed:false,
    sideEffects:'public_knowledge_index_only'
  },scan.failures.length?207:200);
}
