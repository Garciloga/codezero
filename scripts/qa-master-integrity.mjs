#!/usr/bin/env node
/**
 * Nara QA · supply-chain integrity gate for the browser runner.
 * - Playwright version in the QA image must equal package-lock (no drift).
 * - Every third-party action in Nara workflows must be pinned to a full SHA.
 * - A configured runner image must be pinned by sha256 digest, never a mutable tag.
 * Any violation is FAIL; missing optional inputs are reported, never PASS-by-default.
 */
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export function checkIntegrity({lock,dockerfile,workflows,image}){
 const out=[];
 const locked=lock.packages?.['node_modules/@playwright/test']?.version;
 const inImage=dockerfile.match(/@playwright\/test@([\d.]+)/)?.[1];
 out.push({id:'playwright-version-parity',status:locked&&locked===inImage?'PASS':'FAIL',detail:`lock=${locked} image=${inImage}`});
 out.push({id:'lockfile-integrity-hashes',status:Object.entries(lock.packages??{}).filter(([k,v])=>k&&!v.link&&!v.integrity).length===0?'PASS':'FAIL'});
 for(const [name,src] of Object.entries(workflows)){
  const bad=[...src.matchAll(/uses:\s*([^\s#]+)/g)].map(m=>m[1]).filter(u=>!u.startsWith('./')&&!/@[0-9a-f]{40}$/.test(u));
  out.push({id:'pinned-actions:'+name,status:bad.length?'FAIL':'PASS',detail:bad.join(',')});
 }
 out.push({id:'runner-image-digest',status:!image?'BLOCKED':/@sha256:[0-9a-f]{64}$/.test(image)?'PASS':'FAIL',
  detail:image?'':'GARCILOGA_QA_BROWSER_IMAGE not configured (image not yet published)'});
 return out;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const wf=Object.fromEntries(readdirSync(join(root,'.github/workflows')).filter(f=>f.startsWith('nara-qa')).map(f=>[f,readFileSync(join(root,'.github/workflows',f),'utf8')]));
 const r=checkIntegrity({lock:JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8')),dockerfile:readFileSync(join(root,'qa/browser/Dockerfile'),'utf8'),workflows:wf,image:process.env.GARCILOGA_QA_BROWSER_IMAGE});
 for(const c of r)console.log(c.status.padEnd(8)+c.id+(c.detail?' · '+c.detail:''));
 process.exitCode=r.some(c=>c.status==='FAIL')?1:0;
}
