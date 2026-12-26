import {createHash} from 'node:crypto';
import {SITE_ORIGIN,siteUrl,extractPage,extractInternalLinks,parseSitemap} from './site-brain.mjs';

/** Only fixed, same-origin sitemap paths can be fetched as XML. */
function trustedSitemapUrl(raw){
  try{
    const url=new URL(raw,SITE_ORIGIN);
    if(url.protocol!=='https:'||!['garciloga.com','www.garciloga.com'].includes(url.hostname)||
       url.username||url.password||url.port||url.search||url.hash||
       !/^\/sitemap(?:[-_][a-z0-9-]{1,50})?\.xml$/i.test(url.pathname))return null;
    return url.href;
  }catch{return null;}
}

function sitemapChildren(xml){
  if(!/<sitemapindex\b/i.test(xml)||xml.length>2_000_000)return [];
  const urls=new Set();
  for(const block of xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)){
    const value=block[1].match(/<loc\b[^>]*>([\s\S]*?)<\/loc>/i)?.[1]?.trim();
    const allowed=value&&trustedSitemapUrl(value);
    if(!allowed)throw Error('UNSAFE_CHILD_SITEMAP');
    urls.add(allowed);
    if(urls.size>4)throw Error('TOO_MANY_CHILD_SITEMAPS');
  }
  return [...urls];
}


/**
 * Bounded same-site, public-only crawler. Never sends cookies or authorization.
 * No arbitrary URL input: source is fixed at garciloga.com.
 */
export async function readSiteResource(url,{fetcher=fetch,timeoutMs=12000,maxBytes=2_000_000}={}){
  let current=new URL(url,SITE_ORIGIN);
  const signal=AbortSignal.timeout(timeoutMs);
  for(let redirect=0;redirect<=3;redirect++){
    if(current.protocol!=='https:'||!['garciloga.com','www.garciloga.com'].includes(current.hostname)||
       current.username||current.password||current.port||
       (!siteUrl(current.href)&&!trustedSitemapUrl(current.href)))
      throw Error('SOURCE_OUTSIDE_GARCILOGA');
    const response=await fetcher(current.href,{
      redirect:'manual',credentials:'omit',cache:'no-store',
      headers:{'Accept':'text/html, application/xml, text/xml;q=0.9'},
      signal
    });
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');
      if(!location)throw Error('INVALID_REDIRECT');
      current=new URL(location,current);
      // A same-domain redirect into a restricted route explicitly retires the
      // old public evidence. Third-party redirects remain hard failures.
      if(['garciloga.com','www.garciloga.com'].includes(current.hostname)&&
         current.protocol==='https:'&&!siteUrl(current.href)&&
         current.pathname!=='/sitemap.xml')throw Error('NON_PUBLIC_DOCUMENT');
      continue;
    }
    // A permanent 404/410 is not a transient network problem. Retire previously
    // indexed evidence when the public source is definitively gone.
    if([404,410].includes(response.status))throw Error('SOURCE_GONE');
    if(!response.ok)throw Error('SOURCE_UNAVAILABLE');
    const size=Number(response.headers.get('content-length')||0);
    if(size>maxBytes)throw Error('SOURCE_TOO_LARGE');
    const type=response.headers.get('content-type')||'';
    const isSitemap=Boolean(trustedSitemapUrl(current.href));
    if(isSitemap
      ? !/application\/(?:xml|rss\+xml)|text\/xml/i.test(type)
      : !/text\/html|application\/xhtml\+xml/i.test(type))
      throw Error('UNSUPPORTED_SOURCE_TYPE');
    // A noindex response must never be retained as public knowledge.
    // `Cache-Control: private` is NOT such a signal: Next.js sends
    // "private, no-cache, no-store" for every dynamically rendered page, public
    // ones included. This request carries no cookies or authorization, so the
    // body is what any anonymous visitor receives; private routes are excluded
    // by siteUrl() and login redirects are rejected above.
    const robots=response.headers.get('x-robots-tag')||'';
    if(!isSitemap&&/noindex/i.test(robots))
      throw Error('NON_PUBLIC_DOCUMENT');
    const reader=response.body?.getReader();
    if(!reader)throw Error('EMPTY_SOURCE');
    const chunks=[];let total=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.length;
      if(total>maxBytes){await reader.cancel();throw Error('SOURCE_TOO_LARGE');}
      chunks.push(value);
    }
    const bytes=new Uint8Array(total);
    let position=0;
    for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.length;}
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    return {text,contentType:type,finalUrl:current.href};
  }
  throw Error('TOO_MANY_REDIRECTS');
}

/** Discover all URLs declared in Garciloga's public sitemap, no other domains. */
export async function discoverSitePages(options={}){
  try {
    const xml=await readSiteResource(SITE_ORIGIN+'/sitemap.xml',options);
    const documents=[];
    if(/<urlset\b/i.test(xml.text)){
      documents.push(...parseSitemap(xml.text));
    }else if(/<sitemapindex\b/i.test(xml.text)){
      const children=sitemapChildren(xml.text);
      if(!children.length)throw Error('SITEMAP_INDEX_EMPTY');
      for(const child of children){
        const result=await readSiteResource(child,options);
        if(!/<urlset\b/i.test(result.text))throw Error('INVALID_CHILD_SITEMAP');
        documents.push(...parseSitemap(result.text));
      }
    }else throw Error('INVALID_SITEMAP_FORMAT');
    const pages=[...new Set(documents)];
    if(options.strict===true&&pages.length===0)
      throw Error('SITEMAP_HAS_NO_TRUSTED_PAGES');
    return [...new Set([SITE_ORIGIN,...pages])].sort();
  } catch {
    // Manual crawler can follow visible links; admin sync must NOT imply full coverage.
    if(options.strict===true)throw Error('SITEMAP_UNAVAILABLE');
    return [SITE_ORIGIN];
  }
}

/** Bounded crawl: public pages only. Records failures; never fabricates sources. */
export async function crawlSite({fetcher=fetch,maxPages=250,timeoutMs=12000,seedUrls,followLinks=true}={}){
  const limit=Math.min(Math.max(Number.isInteger(maxPages)?maxPages:250,1),1000);
  const sourceOptions={fetcher,timeoutMs};
  const seeds=seedUrls??await discoverSitePages(sourceOptions);
  const queue=[...new Set(seeds.map(u=>siteUrl(u)).filter(Boolean))];
  const seen=new Set();
  const pages=[],failures=[],skipped=[];
  while(queue.length&&seen.size<limit){
    const url=queue.shift();
    if(!url||seen.has(url))continue;
    seen.add(url);
    try {
      const result=await readSiteResource(url,sourceOptions);
      // Do not save the content of /login, /dashboard, or another destination
      // under an old public URL after an on-site redirect.
      const resolved=siteUrl(result.finalUrl);
      if(!resolved||resolved!==url){
        skipped.push({url,reason:'PUBLIC_SOURCE_REDIRECTED'});
        continue;
      }
      const page=extractPage(result.text,url);
      if(page){
        const hash=createHash('sha256').update(page.title+'\n'+page.text).digest('hex');
        pages.push({...page,hash});
      }else skipped.push({url,reason:'NO_INDEXABLE_PUBLIC_MAIN'});
      if(followLinks) {
        for(const href of extractInternalLinks(result.text,url)){
          if(!seen.has(href)&&!queue.includes(href)&&queue.length+seen.size<limit*4)queue.push(href);
        }
      }
    } catch(error){
      const reason=error?.message||'SOURCE_UNAVAILABLE';
      if(reason==='SOURCE_GONE'||reason==='NON_PUBLIC_DOCUMENT')
        skipped.push({url,reason});
      else failures.push({url,reason});
    }
  }
  return {source:SITE_ORIGIN,scanned:seen.size,indexed:pages.length,
    exhausted:queue.length===0,truncated:queue.length>0,failures,skipped,pages};
}

/** Keeps only evidence from the current crawl, not stale previous versions. */
export function reconcileSnapshot(previous,scan,at=new Date().toISOString()){
  if(!scan||!Array.isArray(scan.pages))throw Error('INVALID_SCAN');
  const old=new Map((previous?.pages||[]).map(p=>[p.url,p]));
  const pages=scan.pages.map(p=>({
    ...p,firstSeen:old.get(p.url)?.firstSeen||at,
    changedAt:old.get(p.url)?.hash===p.hash?(old.get(p.url)?.changedAt||at):at,
    checkedAt:at
  }));
  return {schema:1,source:SITE_ORIGIN,generatedAt:at,complete:scan.exhausted&&scan.failures.length===0&&scan.skipped.length===0,
    coverage:{scanned:scan.scanned,indexed:scan.indexed,failed:scan.failures.length,truncated:scan.truncated},
    failures:scan.failures,skipped:scan.skipped,pages};
}
