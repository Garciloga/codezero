import {scanNextPages} from '../../scripts/qa-master-route-inventory.mjs';
import {join} from 'node:path';
/** Broad HTTP health inventory, explicitly separate from functional browser certification. */
export async function runRouteHealth({repo,target,person,orgA,headers={}}){
 if(target.origin!=='https://codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app')throw Error('QA_ROUTE_HEALTH_HOST_REQUIRED');
 const rows=[];
 for(const page of scanNextPages(join(repo,'app'))){
  let path=page.path;
  if(path.startsWith('/teams/*'))path=path.replace('/teams/*','/teams/'+orgA);
  if(path.includes('*')){rows.push({route:page.path,status:'BLOCKED',reason:'CONTENT_FIXTURE_REQUIRED'});continue;}
  const actor=person(/^\/(admin|internal|staff|finance|teams)(\/|$)/.test(path)?'owner':'learner');
  try{
   const response=await actor.ctx.request.get(target.origin+path,{headers,maxRedirects:0,timeout:20000});
   const http=response.status(),location=response.headers().location;
   const foreign=location&&new URL(location,target.origin).origin!==target.origin;
   rows.push({route:page.path,http,status:http>=500?'FAIL':http===200?'PASS':'BLOCKED',reason:http===200?'HTTP_RENDER_ONLY':foreign?'EXTERNAL_REDIRECT_NOT_FOLLOWED':http>=300&&http<400?'AUTH_OR_PRODUCT_REDIRECT':http===404?'FEATURE_OR_FIXTURE_UNAVAILABLE':'ACCESS_OR_RATE_LIMIT'});
  }catch{rows.push({route:page.path,status:'BLOCKED',reason:'QA_HTTP_REQUEST_UNAVAILABLE'});}
 }
 return {kind:'http-health-not-functional-certification',certified:false,rows,totals:Object.fromEntries(['PASS','FAIL','BLOCKED'].map(s=>[s,rows.filter(r=>r.status===s).length]))};
}
