/**
 * Pure, auditable coverage calculation for the public Garciloga site.
 * Reading a sitemap does not prove its URLs render usable content.
 */
import {siteUrl} from './site-brain.mjs';

function canonicalCollection(list) {
  return [...new Set((Array.isArray(list)?list:[])
    .map(value=>siteUrl(value)).filter(Boolean))].sort();
}

/**
 * Manifest URLs are all public-looking, but only recently checked, substantive
 * documents are counted as learned. Extra indexed pages do not inflate coverage.
 */
export function auditSiteCoverage(sitemapUrls,storedRows,{at=new Date(),maxAgeDays=30,sitemapVerified=false}={}){
  const urls=canonicalCollection(sitemapUrls);
  const sitemap=new Set(urls);
  const indexed=new Map();
  for(const p of Array.isArray(storedRows)?storedRows:[]){
    if(!p||typeof p.url!=='string')continue;
    const url=siteUrl(p.url);
    if(!url)continue;
    const checked=Date.parse(p.last_checked_at??'');
    const storedHash=typeof p.content_sha256==='string'&&/^[a-f0-9]{64}$/.test(p.content_sha256);
    // A row must contain verified page text and a source hash.
    if(!storedHash||!Number.isFinite(checked))continue;
    const old=indexed.get(url);
    if(!old||checked>old.checked)indexed.set(url,{url,checked});
  }
  const threshold=new Date(at).getTime()-Math.max(1,Math.min(90,maxAgeDays))*86400_000;
  const missing=[],stale=[],fresh=[];
  for(const url of urls){
    const hit=indexed.get(url);
    if(!hit)missing.push(url);
    else if(hit.checked<threshold)stale.push(url);
    else fresh.push(url);
  }
  const outOfManifest=[...indexed.keys()].filter(url=>!sitemap.has(url));
  const denominator=urls.length;
  const coverage=sitemapVerified&&denominator>0
    ?Number((100*fresh.length/denominator).toFixed(1)):null;
  return {
    source:'https://garciloga.com',sitemapVerified:sitemapVerified&&denominator>0,
    publicPagesDiscovered:denominator,freshPages:fresh.length,
    missingPages:missing.length,stalePages:stale.length,
    outOfManifestPages:outOfManifest.length,
    coveragePercent:coverage,
    complete:coverage===100&&missing.length===0&&stale.length===0&&outOfManifest.length===0,
    sampleMissing:missing.slice(0,20),sampleStale:stale.slice(0,20),
    checkedAt:new Date(at).toISOString()
  };
}
