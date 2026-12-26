/**
 * Storage-agnostic core of the manual public-site sync. It receives a crawl
 * result and a Supabase-like client; it never fetches, never reads cookies and
 * never touches any table except nara_site_pages. Dependency-injected so the
 * exact production logic is exercised by integration tests without E2E.
 */
import {normalizeText} from './site-brain.mjs';
import {retiredSourceUrls} from './site-sync-policy.mjs';

export async function applySiteScan(db,scan,now=new Date().toISOString()){
  // Fail closed: remove previously learned material for public URLs that are
  // conclusively no longer public. Never purge on transient timeout/5xx.
  const retiredUrls=retiredSourceUrls(scan);
  let retired=0;
  const unique=new Map();
  for(const page of scan.pages)unique.set(page.url,page); // never two rows for one URL
  const pages=[...unique.values()];
  const ids=pages.map(p=>p.url);
  let existingRows=[];
  if(ids.length){
    const existing=await db.from('nara_site_pages')
      .select('url,content_sha256,first_seen_at,last_changed_at').in('url',ids);
    if(existing.error||!Array.isArray(existing.data))throw new Error('STORAGE_READ_FAILED');
    existingRows=existing.data;
  }
  const previous=new Map(existingRows.map(p=>[p.url,p]));
  const upserts=pages.map(p=>{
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
  // Only retire conclusive 404/410/noindex/redirects AFTER the new evidence
  // has been persisted. A failed upsert must never delete still-usable
  // evidence as a side effect. The two REST requests are not atomic, so
  // retries remain idempotent and a retirement failure is explicitly reported.
  if(retiredUrls.length){
    const removed=await db.from('nara_site_pages').delete().in('url',retiredUrls).select('url');
    if(removed.error||!Array.isArray(removed.data))throw new Error('KNOWLEDGE_RETIREMENT_FAILED');
    retired=removed.data.length;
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
