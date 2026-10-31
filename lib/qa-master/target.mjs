import {QA_REF} from './catalog.mjs';
const LIVE_HOSTS=new Set([
 'garciloga.com','www.garciloga.com','codezero-nine.vercel.app',
 'codezero-codezerov1.vercel.app','codezero-git-main-codezerov1.vercel.app'
]);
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
 if(!file||typeof file!=='string')return false;
 const {isAbsolute,resolve,relative,sep}=requirePath();
 if(!isAbsolute(file))return false;
 const rel=relative(resolve(repo),resolve(file));
 return !!rel&&(rel.startsWith('..'+sep)||rel==='..');
}
// The node:path import is top-level; encapsulate path policy for unit tests.
import {isAbsolute as abs,resolve as res,relative as relPath,sep as pathSep} from 'node:path';
function requirePath(){return {isAbsolute:abs,resolve:res,relative:relPath,sep:pathSep};}
