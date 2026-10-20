import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// G3 QA only. DO NOT point at production. No mutating requests, screenshots,
// outgoing session files, payment, invitation, or use of an administrator key.
export const QA_HOST='codezero-po1vvatip-codezerov1.vercel.app';
export const QA_ORIGIN='https://'+QA_HOST;
export const QA_PROJECT='lfbviwinvgcydgcpfezp';
export const ORGS=Object.freeze({
  A:{id:'3b9a5c63-f3dc-405a-92f4-5189a175f598',name:'QA E2E Empresa A 20261018'},
  B:{id:'6b849e17-984f-4bd9-941c-ebf72e8aa858',name:'QA E2E Empresa B 20261018'},
});
export const ACTORS=Object.freeze([
  {id:'A_OWNER',state:'a-owner',company:'A',section:'people'},
  {id:'A_LEARNER',state:'a-learner',company:'A',section:'tasks'},
  {id:'B_OWNER',state:'finance',company:'B',section:'people'},
  {id:'B_LEARNER',state:'staff',company:'B',section:'tasks'},
  {id:'OUTSIDER',state:'outsider',company:null,section:null},
]);
export function authorizedAppRequest(url,method) {
  if (!['GET','HEAD'].includes(method)) return false;
  try {return new URL(url).origin===QA_ORIGIN;} catch {return false;}
}
export function stateBelongsToQa(json) {
  if (!json || !Array.isArray(json.cookies) || !Array.isArray(json.origins)) return false;
  const cookieNames=json.cookies.filter(x=>x && typeof x.name==='string' && (x.domain||'').replace(/^\./,'')===QA_HOST)
    .map(x=>x.name);
  const storageNames=json.origins.filter(x=>x.origin===QA_ORIGIN)
    .flatMap(x=>(Array.isArray(x.localStorage)?x.localStorage:[]).map(v=>v.name));
  const names=[...cookieNames,...storageNames].filter(n=>/^sb-[a-z0-9]{20}-auth-token(?:[.-]|$)/.test(n));
  return names.length>0 && names.some(n=>n.startsWith('sb-'+QA_PROJECT+'-auth-token')) &&
    names.every(n=>n.startsWith('sb-'+QA_PROJECT+'-auth-token'));
}
export function deniedForeignPage(pathname,status,foreignId) {
  if (status>=500) return false;
  return [401,403,404].includes(status) ||
    (!pathname.startsWith('/teams/'+foreignId+'/') && pathname!=='/teams/'+foreignId);
}

async function run() {
  assert.equal(process.platform,'win32','BLOCKED: run on the authorized Windows QA computer');
  const appData=process.env.LOCALAPPDATA;
  const token=process.env.VERCEL_OIDC_TOKEN;
  assert.ok(appData && token?.trim(),'BLOCKED: Windows LOCALAPPDATA and private temporary VERCEL_OIDC_TOKEN are required');
  const stateDir=resolve(appData,'Garciloga-QA-Sessions',QA_HOST);
  const paths=new Map();
  for(const actor of ACTORS) {
    const file=join(stateDir,actor.state+'.json');
    const info=await stat(file).catch(()=>null);
    assert.ok(info?.isFile() && info.size>20,'BLOCKED: local QA session missing for '+actor.id);
    const data=JSON.parse(await readFile(file,'utf8'));
    assert.ok(stateBelongsToQa(data),'BLOCKED: session does not belong to garciloga-qa: '+actor.id);
    paths.set(actor.id,file);
  }
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  let passed=0,failed=0;
  const check=(label,ok,detail='')=>{
    console.log((ok?'PASS ':'FAIL ')+label+(ok?'':(' '+String(detail).slice(0,120))));
    if(ok)passed++;else failed++;
  };
  const contexts=[];
  try {
    for(const actor of ACTORS) {
      const context=await browser.newContext({storageState:paths.get(actor.id),viewport:{width:390,height:844},reducedMotion:'reduce'});
      contexts.push(context);
      await context.route('**/*',route=>{
        const request=route.request();
        if(!authorizedAppRequest(request.url(),request.method()))return route.abort();
        const headers={...request.headers(),'x-vercel-trusted-oidc-idp-token':token};
        return route.continue({headers});
      });
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(String(e.message).slice(0,100)));
      const visit=async path=>{
        const response=await page.goto(QA_ORIGIN+path,{waitUntil:'domcontentloaded',timeout:30000});
        await page.locator('body').waitFor({state:'visible',timeout:10000});
        const url=new URL(page.url());
        assert.equal(url.origin,QA_ORIGIN,'BLOCKED: redirected off QA preview');
        return {status:response?.status()??0,path:url.pathname};
      };

      try {
        const list=await visit('/teams');
        const aLinks=await page.locator('a[href="/teams/'+ORGS.A.id+'"]').count();
        const bLinks=await page.locator('a[href="/teams/'+ORGS.B.id+'"]').count();
        check(actor.id+' authenticated company list',list.path==='/teams' && list.status===200);
        check(actor.id+' tenant list isolation',actor.company==='A'?aLinks===1 && bLinks===0:
          actor.company==='B'?bLinks===1 && aLinks===0:aLinks===0 && bLinks===0);

        if(actor.company) {
          const own=ORGS[actor.company];
          const foreign=ORGS[actor.company==='A'?'B':'A'];
          const ownPage=await visit('/teams/'+own.id+'/'+actor.section);
          const hasMain=await page.locator('main h1').count()>0;
          const serverDataError=await page.getByText('No pudimos cargar el equipo',{exact:false}).count()>0;
          check(actor.id+' own role-scoped page',ownPage.status===200 &&
            ownPage.path==='/teams/'+own.id+'/'+actor.section && hasMain && !serverDataError);

          const foreignPage=await visit('/teams/'+foreign.id+'/'+actor.section);
          check(actor.id+' denied direct foreign URL',deniedForeignPage(foreignPage.path,foreignPage.status,foreign.id),
            'route/access gate did not deny');
        } else {
          for(const key of ['A','B']){
            const foreign=ORGS[key];
            const result=await visit('/teams/'+foreign.id+'/people');
            check(actor.id+' denied '+key+' direct URL',deniedForeignPage(result.path,result.status,foreign.id));
          }
        }
        check(actor.id+' no unhandled JS exception',errors.length===0,errors.length+' errors');
      } catch(e) {
        check(actor.id+' browser flow',false,
          String(e.message||e).replace(/https?:\/\/\S+/g,'[URL]').slice(0,110));
      }
    }
  } finally {
    await Promise.all(contexts.map(ctx=>ctx.close()));
    await browser.close();
  }
  console.log('G3 TENANT READ-ONLY '+passed+' PASS '+failed+' FAIL; no write requests allowed');
  if(failed)process.exitCode=1;
  // X-01/X-02 partial browser evidence, NOT full enterprise 35/35 certification.
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  run().catch(e=>{console.error('BLOCKED G3: '+String(e?.message||e).slice(0,200));process.exitCode=2;});
