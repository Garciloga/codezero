import {createHmac,timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from '../../../../lib/admin';
import {discoverSitePages} from '../../../../lib/nara/site-crawler.mjs';
import {planDailySiteSync} from '../../../../lib/nara/site-sync-plan.mjs';
import {syncPublicGarcilogaUrls} from '../../../../lib/nara/site-sync-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'
}});

function authorized(request:Request){
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const header=request.headers.get('authorization')??'';
  if(!header.startsWith('Bearer '))return false;
  const token=header.slice(7);
  if(token.length!==secret.length)return false;
  return timingSafeEqual(
    createHmac('sha256',secret).update('nara-public-site-learning').digest(),
    createHmac('sha256',token).update('nara-public-site-learning').digest()
  );
}

/**
 * Bounded site-only learning; disabled by default.
 * Never publishes content, contacts prospects, spends on AI APIs or reads private sessions.
 */
export async function GET(request:Request){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1'||
     process.env.GARCILOGA_NARA_SITE_AUTOLEARN_ENABLED!=='1')
    return respond({error:'NOT_FOUND'},404);
  if(!authorized(request))return respond({error:'FORBIDDEN'},403);
  try{
    const sitemap=await discoverSitePages({strict:true,timeoutMs:8000});
    if(sitemap.length>1000||sitemap.length<1)
      return respond({error:'SOURCE_COVERAGE_UNAVAILABLE'},503);
    const db=createAdminSupabase();
    const result=await db.from('nara_site_pages')
      .select('url,last_checked_at').order('url').limit(1001);
    if(result.error||!Array.isArray(result.data)||result.data.length>1000)
      return respond({error:'STORAGE_NOT_READY'},503);
    const selected=planDailySiteSync(sitemap,result.data,4,new Date());
    if(selected.length===0)return respond({
      indexed:0,discovered:sitemap.length,complete:false,externalModelUsed:false
    });
    const scan=await syncPublicGarcilogaUrls(selected);
    // Cron describes one bounded batch, never declares the whole corpus complete.
    return respond({
      discovered:sitemap.length,selected:selected.length,indexed:scan.indexed,
      added:scan.added,updated:scan.updated,unchanged:scan.unchanged,
      failures:scan.failures.length,failedUrls:scan.failures.map(f=>f.url),
      skipped:scan.skipped.length,skippedUrls:scan.skipped.map(f=>f.url),
      source:'https://garciloga.com',fullCoverageVerified:false,
      externalModelUsed:false,privatePagesIndexed:false,providerSpendAllowed:false
    },scan.failures.length?207:200);
  }catch{
    return respond({error:'SITE_LEARNING_UNAVAILABLE',fullCoverageVerified:false},503);
  }
}
