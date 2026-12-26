/**
 * Read-only HTTP audit of the authored public guide pages.
 * 
 * No user-supplied hosts, auth headers, cookies, redirects, APIs, writes,
 * paid providers or private data. Output is evidence to REVIEW, not a stamp
 * of human certification. Run only from a trusted environment.
 */
import {usageGuides} from '../../lib/public-usage-guides.ts';
import {siteUrl,extractPage,parseSitemap} from '../../lib/nara/site-brain.mjs';

export const GUIDE_SITE='https://garciloga.com';
export const MAX_GUIDE_BYTES=3_000_000;
export const MAX_SITEMAP_BYTES=5_000_000;
const guideUrl=guide=>GUIDE_SITE+'/guias/'+guide.slug;
const normalize=s=>String(s??'').replace(/\s+/gu,' ').trim();
const exactlyExpected=usageGuides.map(guideUrl);
/** Reviewed inventory size: publishing or removing a guide must update it here on purpose. */
const EXPECTED_GUIDE_COUNT=130;
if(exactlyExpected.length!==EXPECTED_GUIDE_COUNT||new Set(exactlyExpected).size!==EXPECTED_GUIDE_COUNT)
 throw Error('INVALID_PUBLIC_GUIDE_INVENTORY');

async function boundedText(response,maxBytes){
 const length=Number(response.headers.get('content-length'));
 if(Number.isFinite(length)&&length>maxBytes)throw Error('CONTENT_TOO_LARGE');
 if(!response.body||!response.body.getReader)throw Error('MISSING_RESPONSE_BODY');
 const reader=response.body.getReader();
 const chunks=[];
 let bytes=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value?.byteLength??0;
   if(bytes>maxBytes)throw Error('CONTENT_TOO_LARGE');
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const aggregate=new Uint8Array(bytes);
 let offset=0;
 for(const chunk of chunks){aggregate.set(chunk,offset);offset+=chunk.byteLength;}
 return new TextDecoder('utf-8').decode(aggregate);
}
async function readPublic(url,{fetchImpl,contentType,maxBytes,timeoutMs}){
 const isSitemap=contentType==='xml'&&url===GUIDE_SITE+'/sitemap.xml';
 const isGuide=contentType==='html'&&exactlyExpected.includes(url)&&siteUrl(url)===url;
 if(!isSitemap&&!isGuide)throw Error('FORBIDDEN_FETCH_URL');
 const response=await fetchImpl(url,{
  method:'GET',redirect:'manual',cache:'no-store',
  credentials:'omit',
  signal:AbortSignal.timeout(timeoutMs),
  headers:{Accept:contentType==='xml'?'application/xml,text/xml':'text/html'}
 });
 const status=response.status;
 if(status!==200)throw Error('HTTP_'+status);
 // Do not follow login/SSO/preview redirects, or index JSON/RSC responses.
 const mime=String(response.headers.get('content-type')??'').toLowerCase();
 if(contentType==='xml'?!/(?:application|text)\/xml\b/.test(mime):
   !/^text\/html\b/.test(mime))
  throw Error('UNEXPECTED_CONTENT_TYPE');
 const body=await boundedText(response,maxBytes);
 return {status,body};
}
/**
 * @param {{fetchImpl?:Function,now?:string,timeoutMs?:number,concurrency?:number}} config
 */
export async function crawlPublicUsageGuides({
 fetchImpl=fetch,now=new Date().toISOString(),timeoutMs=8000,concurrency=4
}={}){
 if(typeof fetchImpl!=='function'||!Number.isFinite(Date.parse(now))||
    !Number.isInteger(timeoutMs)||timeoutMs<500||timeoutMs>30000||
    !Number.isInteger(concurrency)||concurrency<1||concurrency>8)
  throw Error('INVALID_CRAWL_CONFIGURATION');
 const sitemapUrl=GUIDE_SITE+'/sitemap.xml';
 let sitemap=new Set(),sitemapStatus=0,sitemapError=null;
 try{
  const response=await readPublic(sitemapUrl,{fetchImpl,contentType:'xml',
   maxBytes:MAX_SITEMAP_BYTES,timeoutMs});
  sitemapStatus=response.status;
  sitemap=new Set(parseSitemap(response.body));
  if(sitemap.size===0)throw Error('SITEMAP_EMPTY');
 }catch(error){sitemapError=String(error?.message??error).slice(0,160);}
 const pages=new Array(usageGuides.length);
 let index=0;
 const worker=async()=>{
  while(true){
   const next=index++;
   if(next>=usageGuides.length)return;
   const guide=usageGuides[next],url=guideUrl(guide);
   const page={url,httpStatus:0,publicNoAuth:false,inSitemap:sitemap.has(url),
    fetchedAt:null,text:null,faqAnchorsPresent:false,error:null};
   pages[next]=page;
   try{
    const response=await readPublic(url,{fetchImpl,contentType:'html',
     maxBytes:MAX_GUIDE_BYTES,timeoutMs});
    page.httpStatus=response.status;
    const extracted=extractPage(response.body,url);
    if(!extracted)throw Error('PUBLIC_PAGE_TEXT_UNVERIFIED');
    const anchors=[guide.faqs[0]?.q,guide.faqs.at(-1)?.q].filter(Boolean);
    const found=anchors.every(q=>normalize(extracted.text).includes(normalize(q)));
    if(!found)throw Error('EXPECTED_PUBLIC_FAQ_MISSING');
    if(!page.inSitemap)throw Error('GUIDE_NOT_IN_SITEMAP');
    page.text=extracted.text;
    page.fetchedAt=now;
    page.faqAnchorsPresent=true;
    page.publicNoAuth=true;
   }catch(error){page.error=String(error?.message??error).slice(0,160);}
  }
 };
 await Promise.all(Array.from({length:concurrency},()=>worker()));
 const complete=pages.every(page=>page.publicNoAuth&&page.inSitemap&&page.faqAnchorsPresent);
 return {
  schemaVersion:1,siteOrigin:GUIDE_SITE,sitemapUrl,sitemapStatus,
  publicSitemapParsed:!sitemapError,sitemapError,
  guideCount:usageGuides.length,expectedGuideCount:EXPECTED_GUIDE_COUNT,
  guideUrlsMatch:new Set(pages.map(p=>p.url)).size===EXPECTED_GUIDE_COUNT,
  verifiedPublicGuideCount:pages.filter(p=>p.publicNoAuth).length,
  failures:pages.filter(p=>!p.publicNoAuth).length,
  complete,safeForNaraCert:false,
  crawlCompletedAt:now,pages,
  note:'External public HTTP evidence only. Does NOT validate factual accuracy or reviewer identity.'
 };
}
