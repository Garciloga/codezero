import test from 'node:test';
import assert from 'node:assert/strict';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {crawlPublicUsageGuides,GUIDE_SITE}
 from '../scripts/lib/nara-public-live-guide-crawl.mjs';

const DATE='2026-11-16T22:00:00Z';
const pathOf=g=>GUIDE_SITE+'/guias/'+g.slug;
function pageHtml(g){
 const faqs=g.faqs.map(f=>'<p><strong>'+f.q+'</strong> '+f.a+'</p>').join('\n');
 return '<!doctype html><html><head><title>'+g.title+
  '</title></head><body><main><header><h1>'+g.title+
  '</h1></header><article><p>'+g.summary+'</p><h2>Preguntas frecuentes</h2>'+
  faqs+'</article></main></body></html>';
}
function mockFetch({redirectSlug=null,missingSlug=null,loginSlug=null,
 contentTypeSlug=null,tooLongSlug=null}={}){
 const urls=[],fetchImpl=async(url,options)=>{
  urls.push(url);
  assert.equal(options.redirect,'manual');
  assert.equal(options.credentials,'omit');
  const all=usageGuides.map(pathOf);
  if(url===GUIDE_SITE+'/sitemap.xml'){
   return new Response('<?xml version="1.0"?><urlset>'+
    all.filter(p=>!p.endsWith('/'+missingSlug))
     .map(p=>'<url><loc>'+p+'</loc></url>').join('')+'</urlset>',
    {status:200,headers:{'content-type':'application/xml'}});
  }
  assert.ok(all.includes(url),'Unexpected request '+url);
  const g=usageGuides.find(g=>pathOf(g)===url);
  if(g.slug===redirectSlug)return new Response(null,{status:302,headers:{location:'https://other.example/login'}});
  if(g.slug===contentTypeSlug)return new Response('{}',{status:200,headers:{'content-type':'application/json'}});
  if(g.slug===tooLongSlug)return new Response('unneeded',{status:200,headers:{'content-type':'text/html','content-length':'9000000'}});
  const html=g.slug===loginSlug?
   '<html><head><title>Iniciar sesión</title></head><body><main>'+
   '<p>Para consultar contenidos de tu cuenta, inicia sesión en la plataforma.</p>'+
   '<p>Esta pantalla no es una guía de instrucciones para usuarios.</p>'+
   '<p>Este contenido se muestra a visitantes sin autenticación.</p>'+
   '</main></body></html>':pageHtml(g);
  return new Response(html,{status:200,headers:{'content-type':'text/html'}});
 };
 return {fetchImpl,urls};
}

test('crawl accepts the complete publicly rendered guide FAQs and no other hosts',async()=>{
 const mock=mockFetch();
 const result=await crawlPublicUsageGuides({fetchImpl:mock.fetchImpl,now:DATE});
 assert.equal(result.guideCount,135);
 assert.equal(result.verifiedPublicGuideCount,135);
 assert.equal(result.failures,0);
 assert.equal(result.complete,true);
 assert.equal(result.publicSitemapParsed,true);
 assert.equal(result.safeForNaraCert,false);
 assert.equal(mock.urls.length,136);
 assert.ok(mock.urls.every(x=>x===GUIDE_SITE+'/sitemap.xml'||x.startsWith(GUIDE_SITE+'/guias/')));
 assert.ok(result.pages.every(x=>x.faqAnchorsPresent&&x.inSitemap&&
  x.httpStatus===200&&x.publicNoAuth===true&&x.text.length>80));
});

test('crawl never follows login redirects or leaks credentials',async()=>{
 const g=usageGuides[0];
 const mock=mockFetch({redirectSlug:g.slug});
 const result=await crawlPublicUsageGuides({fetchImpl:mock.fetchImpl,now:DATE});
 assert.equal(result.complete,false);
 assert.equal(result.failures,1);
 const failed=result.pages.find(p=>p.url===pathOf(g));
 assert.equal(failed.publicNoAuth,false);
 assert.equal(failed.error,'HTTP_302');
 assert.equal(mock.urls.length,136,'no redirect is followed');
});

test('login HTML, JSON, oversized responses and missing sitemap guides fail closed',async()=>{
 for(const key of ['loginSlug','contentTypeSlug','tooLongSlug','missingSlug']){
  const g=usageGuides[2];
  const result=await crawlPublicUsageGuides({
   fetchImpl:mockFetch({[key]:g.slug}).fetchImpl,now:DATE
  });
  assert.equal(result.complete,false,key);
  assert.equal(result.failures,1,key);
  const page=result.pages.find(p=>p.url===pathOf(g));
  assert.equal(page.publicNoAuth,false,key);
  assert.ok(page.error,key);
 }
});

test('invalid parameters never cause a network request',async()=>{
 const mock=mockFetch();
 await assert.rejects(()=>crawlPublicUsageGuides({
  fetchImpl:mock.fetchImpl,now:'NOT_DATE'}),/INVALID_CRAWL_CONFIGURATION/);
 await assert.rejects(()=>crawlPublicUsageGuides({
  fetchImpl:mock.fetchImpl,concurrency:99}),/INVALID_CRAWL_CONFIGURATION/);
 assert.equal(mock.urls.length,0);
});
