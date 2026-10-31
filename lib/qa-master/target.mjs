import {isAbsolute,resolve,relative,sep} from 'node:path';
import {QA_PROJECT_REF as QA_REF} from './catalog.mjs';
const LIVE_HOSTS=new Set([
 'garciloga.com','www.garciloga.com','codezero-nine.vercel.app',
 'codezero-codezerov1.vercel.app','codezero-git-main-codezerov1.vercel.app'
]);
/** Environment binding is operator-attested; never consider it independent proof. */
export function validatedQAPreview(env,{sha,clean=true}={}){
 const base=env.GARCILOGA_QA_BASE_URL,host=env.GARCILOGA_QA_APPROVED_HOST;
 if(!base||!host||!sha||!clean)return null;
 let u;try{u=new URL(base);}catch{return null;}
 if(u.origin!==base||u.protocol!=='https:'||u.hostname!==host||
    !host.endsWith('.vercel.app')||LIVE_HOSTS.has(host)||host.includes('-git-main-')||
    u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;
 if(env.GARCILOGA_QA_PROJECT_REF!==QA_REF||env.GARCILOGA_QA_DEPLOYMENT_SHA!==sha||
    !/^dpl_[A-Za-z0-9]+$/.test(env.GARCILOGA_QA_DEPLOYMENT_ID??'')||
    env.GARCILOGA_QA_ENV_CONFIRMED!=='1')return null;
 return u;
}
export function verifyPrivateFileTarget(file,repo){
 if(!file||typeof file!=='string'||!isAbsolute(file))return false;
 const path=relative(resolve(repo),resolve(file));
 return !!path&&(path.startsWith('..'+sep)||path==='..');
}

/**
 * Independent server-side preview assertion before any QA credentials are sent.
 * No client-supplied Boolean can substitute the actual server binding.
 */
export async function verifyServerAttestation(target,sha,{fetcher=fetch,oidcToken=null}={}){
 if(!target||!sha||!target.origin)return false;
 try{
  const headers={Accept:'application/json'};
  if(oidcToken)headers['x-vercel-trusted-oidc-idp-token']=oidcToken;
  const res=await fetcher(target.origin+'/api/qa-master/attestation',{
   method:'GET',redirect:'error',headers,signal:AbortSignal.timeout(9000)
  });
  if(res.status!==200||!res.headers?.get('content-type')?.includes('application/json'))return false;
  const body=await res.json();
  return body?.schemaVersion===1&&body?.environment==='qa'&&body?.projectRef===QA_REF&&body?.sha===sha;
 }catch{return false;}
}
