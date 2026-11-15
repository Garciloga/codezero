import 'server-only';
import {createAdminSupabase} from '../admin';
import {crawlSite} from './site-crawler.mjs';
import {siteUrl} from './site-brain.mjs';
import {applySiteScan} from './site-sync-core.mjs';
import {approvedSiteLearningStorage} from './site-storage-guard.mjs';

/**
 * Only owner or authenticated cron routes may call this service.
 * It never reads authenticated content, sends cookies, or touches tenant tables.
 * Crawl failures are recorded in the result, not silently marked as successful.
 */
export async function syncPublicGarcilogaUrls(urls:readonly string[], options:{followLinks?:boolean;maxPages?:number;timeoutMs?:number}={}){
  if(!approvedSiteLearningStorage())throw new Error('QA_SITE_STORAGE_REQUIRED');
  if(!Array.isArray(urls)||urls.length<1||urls.length>5||
    urls.some(url=>typeof url!=='string'||siteUrl(url)!==url))
    throw new Error('INVALID_SOURCE_URLS');
  if(options.followLinks!==undefined&&typeof options.followLinks!=='boolean')
    throw new Error('INVALID_CRAWL_OPTIONS');
  const cap=options.maxPages??urls.length;
  const timeoutMs=options.timeoutMs??9000;
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<6000||timeoutMs>10000||
    !Number.isSafeInteger(cap)||cap<1||cap>5||
    (options.followLinks!==true&&cap!==urls.length))
    throw new Error('INVALID_CRAWL_OPTIONS');
  const scan=await crawlSite({
    seedUrls:[...new Set(urls)],followLinks:options.followLinks===true,
    maxPages:cap,timeoutMs
  });
  return applySiteScan(createAdminSupabase(),scan);
}
