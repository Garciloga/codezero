import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {assertQaPreviewUrl} from './enterprise-qa-http-e2e.mjs';

const PUBLIC_PATHS=['/','/programas','/companies','/pricing'];
const PRIVATE_PATHS=['/admin','/api/','/dashboard','/profile','/login','/checkout'];

export async function probeQaPublicIndexing(base,fetcher=fetch,authorization={}) {
  const origin=assertQaPreviewUrl(base);
  const token=authorization.bypassSecret||'';
  const reports=[];
  async function probe(name,path,validate) {
    try {
      const response=await fetcher(origin+path,{
        method:'GET',redirect:'manual',
        headers:{...(token?{'x-vercel-protection-bypass':token}:{})},
        signal:AbortSignal.timeout(15000),
      });
      assert.equal(response.status,200,'HTTP '+response.status);
      const body=await response.text();
      await validate(body,response);
      reports.push({name,ok:true,http:200});
    } catch(error) {
      reports.push({name,ok:false,error:String(error.message||error).slice(0,170)});
    }
  }
  await probe('indexing robots.txt excludes protected paths','/robots.txt',text=>{
    const lines=text.split(/\r?\n/).map(x=>x.trim().toLowerCase());
    assert.ok(lines.includes('user-agent: *'));
    for(const path of PRIVATE_PATHS)assert.ok(lines.includes('disallow: '+path.toLowerCase()),path);
    assert.ok(lines.includes('sitemap: '+origin+'/sitemap.xml'));
  });
  await probe('sitemap.xml includes only QA canonical URLs','/sitemap.xml',text=>{
    assert.match(text,/<urlset\s/);
    const urls=[...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
    assert.ok(urls.length>=PUBLIC_PATHS.length,'not enough URLs');
    for(const path of PUBLIC_PATHS) {
      assert.ok(urls.includes(origin+(path==='/'?'':path)),path+' missing from sitemap');
    }
    for(const value of urls){
      const u=new URL(value);
      assert.equal(u.origin,origin,'foreign sitemap origin');
      assert.equal(u.username,'');
      assert.equal(u.password,'');
      assert.ok(!u.search&&!u.hash,'no query strings in sitemap');
      assert.ok(!PRIVATE_PATHS.some(path=>u.pathname===path.replace(/\/$/,'')||
        u.pathname.startsWith(path)),'sitemap contains protected URL');
    }
  });
  await probe('social preview asset is an image','/social/codezero',async(_text,response)=>{
    const ct=response.headers?.get?.('content-type')||'';
    assert.match(ct,/^image\//,'social image content-type');
  });
  return reports;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const result=await probeQaPublicIndexing(process.env.QA_BASE_URL,fetch,{
      bypassSecret:process.env.VERCEL_AUTOMATION_BYPASS_SECRET||'',
    });
    for(const r of result)console.log((r.ok?'PASS ':'FAIL ')+r.name+(r.error?' — '+r.error:''));
    console.log('QA_PUBLIC_INDEXING_RESULTS '+result.filter(r=>r.ok).length+'/'+result.length);
    if(result.some(r=>!r.ok))process.exitCode=1;
  }catch(e){console.error('QA_PUBLIC_INDEXING_BLOCKED '+e.message);process.exitCode=1;}
}
