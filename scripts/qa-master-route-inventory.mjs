#!/usr/bin/env node
/**
 * Automatic route inventory for Garciloga QA. Every future Next.js page is
 * discovered without manually changing Nara's QA catalog.
 *
 * Evidence of a planned journey IS NOT evidence of a passing browser E2E.
 * Never contacts providers, reads credentials or changes user data.
 */
import {readdirSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pathToFileURL} from 'node:url';
import {QA_MODULES} from '../lib/qa-master/catalog.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));

export function scanNextPages(appDir){
 const found=[];
 function walk(dir,parts=[]){
  let items;
  try{items=readdirSync(dir,{withFileTypes:true});}catch{return;}
  for(const ent of items){
   if(ent.isSymbolicLink())continue;
   if(ent.isDirectory()){
    if(ent.name==='api'||ent.name.startsWith('@')||ent.name==='_private')continue;
    walk(join(dir,ent.name),[...parts,ent.name]);continue;
   }
   if(!ent.isFile()||!/^page\.(?:tsx|ts|jsx|js)$/.test(ent.name))continue;
   const segments=parts.filter(s=>!(/^\(.*\)$/.test(s)||s.startsWith('@'))).map(s=>
    /^\[\[?\.\.\..+\]\]?$/.test(s)?'*':
    /^\[.+\]$/.test(s)?'*':s);
   const pathname='/'+segments.join('/');
   found.push({path:pathname,source:relative(appDir,join(dir,ent.name)).split(sep).join('/')});
  }
 }
 walk(appDir);
 return found.sort((a,b)=>a.path.localeCompare(b.path)||a.source.localeCompare(b.source));
}
const normalizeJourney=path=>path.split(/[?#]/)[0].replace(/\{orgA\}/g,'*').replace(/\/+/g,'/').replace(/\/$/,'')||'/';
export function buildInventory(pages,modules,baseline=[]){
 const oldSources=new Set(baseline.map(x=>x.source));
 const known=modules.flatMap(m=>m.journeys.map(j=>({module:m.id,path:normalizeJourney(j.path),expect:j.expect})));
 const entries=pages.map(p=>{
  const plans=known.filter(j=>j.path===p.path ||
   // Dynamic ids must be explicit in both the actual page and QA journey.
   (j.path.split('/').length===p.path.split('/').length&&
    j.path.split('/').every((s,i)=>s===p.path.split('/')[i]||s==='*'||p.path.split('/')[i]==='*')));
  return {...p,plannedBy:[...new Set(plans.map(j=>j.module))].sort(),
   isNewRoute:!oldSources.has(p.source),
   state:plans.length?'PLANNED_NOT_TESTED':'UNMAPPED_QA_REVIEW'};
 });
 const unmapped=entries.filter(x=>x.state==='UNMAPPED_QA_REVIEW');
 const newRoutes=entries.filter(x=>x.isNewRoute);
 const unplannedNew=newRoutes.filter(x=>x.state==='UNMAPPED_QA_REVIEW');
 return {
  schemaVersion:1,kind:'discovered-next-routes-not-certification',
  totalRoutes:entries.length,
  mappedRoutes:entries.length-unmapped.length,unmappedRoutes:unmapped.length,
  newRoutes:newRoutes.length,unplannedNewRoutes:unplannedNew.length,
  newRouteSources:newRoutes.map(x=>x.source),
  browserE2ECertified:false,productionAuthorized:false,
  routes:entries
 };
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const baseline=JSON.parse(readFileSync(join(root,'qa/baselines/next-routes-20261101.json'),'utf8'));
 if(baseline.schemaVersion!==1||baseline.kind!=='reviewed-route-baseline-not-certification'||
    !Array.isArray(baseline.routes)||baseline.routeCount!==baseline.routes.length)throw Error('QA_ROUTE_BASELINE_INVALID');
 const result=buildInventory(scanNextPages(join(root,'app')),QA_MODULES,baseline.routes);
 result.baselineSourceSha=baseline.sourceSha;
 result.generatedAt=new Date().toISOString();
 const dir=join(root,'reports','qa-master');
 mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,'route-inventory.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
 console.log('NARA_QA_ROUTE_DISCOVERY PASS · routes='+result.totalRoutes+
  ' · with_test_plan='+result.mappedRoutes+
  ' · needs_qa_review='+result.unmappedRoutes+
  ' · newly_added='+result.newRoutes+
  ' · new_without_qa_plan='+result.unplannedNewRoutes+
  ' · evidence=reports/qa-master/route-inventory.json');
 // An unmapped route is an explicit QA debt, never a fabricated PASS.
}
