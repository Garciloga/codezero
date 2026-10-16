import test from 'node:test';
import assert from 'node:assert/strict';
import {probeQaPublicIndexing} from '../scripts/enterprise-qa-public-indexing-e2e.mjs';
const ORIGIN='https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app';
const robots=['User-Agent: *','Disallow: /admin','Disallow: /api/','Disallow: /dashboard',
'Disallow: /profile','Disallow: /login','Disallow: /checkout','Sitemap: '+ORIGIN+'/sitemap.xml'].join('\n');
const urls=['','/programas','/companies','/pricing'];
const sitemap='<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
urls.map(path=>'<url><loc>'+ORIGIN+path+'</loc></url>').join('')+'</urlset>';
const make=(text,type='text/plain',status=200)=>({status,text:async()=>text,
 headers:{get:k=>k==='content-type'?type:null}});
const ok={
 '/robots.txt':make(robots),
 '/sitemap.xml':make(sitemap,'application/xml'),
 '/social/codezero':make('binary mock','image/png'),
};
const transport=map=>async(url,opts)=>{
 assert.equal(opts.method,'GET');
 assert.equal(opts.redirect,'manual');
 assert.ok(url.startsWith(ORIGIN+'/'));
 return map[new URL(url).pathname]||make('missing',undefined,404);
};
test('QA public indexing checks pass with strict robots, sitemap, image',async()=>{
 const result=await probeQaPublicIndexing(ORIGIN,transport(ok));
 assert.equal(result.length,3);
 assert.deepEqual(result.map(x=>x.ok),[true,true,true]);
});
test('QA public indexing detects private URL accidentally indexed',async()=>{
 const result=await probeQaPublicIndexing(ORIGIN,transport({
 ...ok,'/sitemap.xml':make(sitemap.replace('</urlset>',
 '<url><loc>'+ORIGIN+'/login</loc></url></urlset>'),'application/xml'),
 }));
 assert.deepEqual(result.filter(x=>!x.ok).map(x=>x.name),[
 'sitemap.xml includes only QA canonical URLs',
 ]);
});
test('QA public indexing refuses foreign sitemap origin and lost robots denial',async()=>{
 const result=await probeQaPublicIndexing(ORIGIN,transport({
 ...ok,
 '/robots.txt':make(robots.replace('Disallow: /admin','Allow: /admin')),
 '/sitemap.xml':make(sitemap.replace(ORIGIN+'/companies','https://example.invalid/companies'),'application/xml'),
 }));
 assert.deepEqual(result.map(x=>x.ok),[false,false,true]);
});
test('QA public indexing detects unavailable asset and refuses production base',async()=>{
 const result=await probeQaPublicIndexing(ORIGIN,transport({
 ...ok,'/social/codezero':make('oops','text/html',200),
 }));
 assert.deepEqual(result.map(x=>x.ok),[true,true,false]);
 await assert.rejects(
  probeQaPublicIndexing('https://codezero-nine.vercel.app',transport(ok)),
  /QA_PREVIEW_URL_REQUIRED/,
 );
});
