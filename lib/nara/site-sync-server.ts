import 'server-only';
import {createAdminSupabase} from '../admin';
import {crawlSite} from './site-crawler.mjs';
import {normalizeText,siteUrl} from './site-brain.mjs';
import {retiredSourceUrls} from './site-sync-policy.mjs';
import {approvedSiteLearningStorage} from './site-storage-guard.mjs';

/**
 * Only owner or authenticated cron routes may call this service.
 * It never reads authenticated content, sends cookies, or touches tenant tables.
 * Crawl failures are recorded in the result, not silently marked as successful.
 */
export async function syncPublicGarcilogaUrls(urls:readonly string[], options:{followLinks?:boolean;maxPages?:number}={}){
  if(!approvedSiteLearningStorage())throw new Error('QA_SITE_STORAGE_REQUIRED');
  if(!Array.isArray(urls)||urls.length<1||urls.length>5||
    urls.some(url=>typeof url!=='string'||siteUrl(url)!==url))
    throw new Error('INVALID_SOURCE_URLS');
  if(options.followLinks!==undefined&&typeof options.followLinks!=='boolean')
    throw new Error('INVALID_CRAWL_OPTIONS');
  const cap=options.maxPages??urls.length;
  if(!Number.isSafeInteger(cap)||cap<1||cap>5||
    (options.followLinks!==true&&cap!==urls.length))
    throw new Error('INVALID_CRAWL_OPTIONS');
  const scan=await crawlSite({
    seedUrls:[...new Set(urls)],followLinks:options.followLinks===true,
    maxPages:cap,timeoutMs:6000
  });
  const db=createAdminSupabase();
  // Fail closed: first remove any previously learned material for public URLs
  // which are no longer public, no longer exist, or no longer render safely.
  // Never purge on transient timeout/5xx; those sources retain the 30-day TTL.
  const retiredUrls=retiredSourceUrls(scan);
  let retired=0;
  if(retiredUrls.length){
    const removed=await db.from('nara_site_pages')
      .delete().in('url',retiredUrls).select('url');
    if(removed.error||!Array.isArray(removed.data))
      throw new Error('KNOWLEDGE_RETIREMENT_FAILED');
    retired=removed.data.length;
  }
  const ids=scan.pages.map(p=>p.url);
  let existingRows:{url:string;content_sha256:string;first_seen_at:string;last_changed_at:string}[]=[];
  if(ids.length){
    const existing=await db.from('nara_site_pages')
      .select('url,content_sha256,first_seen_at,last_changed_at').in('url',ids);
    if(existing.error||!Array.isArray(existing.data))throw new Error('STORAGE_READ_FAILED');
    existingRows=existing.data;
  }
  const previous=new Map(existingRows.map(p=>[p.url,p]));
  const now=new Date().toISOString();
  const upserts=scan.pages.map(p=>{
    const old=previous.get(p.url);
    return {
      url:p.url,title:p.title,page_text:p.text,
      search_text:normalizeText(p.title+' '+p.text),content_sha256:p.hash,
      first_seen_at:old?.first_seen_at??now,
      last_changed_at:old?.content_sha256===p.hash?(old.last_changed_at??now):now,
      last_checked_at:now
    };
  });
  if(upserts.length){
    const write=await db.from('nara_site_pages').upsert(upserts,{onConflict:'url'});
    if(write.error)throw new Error('STORAGE_WRITE_FAILED');
  }
  return {visited:scan.scanned,indexed:scan.indexed,
    failures:scan.failures.map(({url,reason})=>({url,reason})),
    skipped:scan.skipped.map(({url,reason})=>({url,reason})),
    retired,
    unchanged:upserts.filter(row=>previous.get(row.url)?.content_sha256===row.content_sha256).length,
    added:upserts.filter(row=>!previous.has(row.url)).length,
    updated:upserts.filter(row=>{
      const old=previous.get(row.url);
      return old&&old.content_sha256!==row.content_sha256;
    }).length,
    source:'https://garciloga.com',externalModelUsed:false,privatePagesIndexed:false};
}
