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
import {MODULE_PATHS} from '../lib/qa-master/impact.mjs';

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

/**
 * Enumerate Next.js route handlers and explicit HTTP methods, including
 * API-only additions. This is source coverage inventory, never a live E2E test.
 */
export function scanNextHandlers(appDir){
 const found=[];
 const methodsPattern=/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|export\s+(?:const|let)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
 function walk(dir,parts=[]){
  let items;
  try{items=readdirSync(dir,{withFileTypes:true});}catch{return;}
  for(const ent of items){
   if(ent.isSymbolicLink())continue;
   if(ent.isDirectory()){
    if(ent.name.startsWith('@')||ent.name==='_private')continue;
    walk(join(dir,ent.name),[...parts,ent.name]);
    continue;
   }
   if(!ent.isFile()||!/^route\.(?:ts|js|tsx|jsx)$/.test(ent.name))continue;
   const source=relative(appDir,join(dir,ent.name)).split(sep).join('/');
   const segments=parts.filter(part=>!(/^\(.*\)$/.test(part))).map(part=>/^\[.+\]$/.test(part)?'*':part);
   const path='/'+segments.join('/');
   const content=readFileSync(join(dir,ent.name),'utf8');
   const methods=[...new Set([...content.matchAll(methodsPattern)].map(m=>m[1]||m[2]))];
   for(const method of methods.length?methods:['UNKNOWN'])
    found.push({path,source,method});
  }
 }
 walk(appDir);
 return found.sort((a,b)=>a.path.localeCompare(b.path)||a.method.localeCompare(b.method)||a.source.localeCompare(b.source));
}
export function buildHandlerInventory(handlers,modules){
 const entries=handlers.map(h=>{
  const repositoryPath='app/'+h.source;
  const moduleOwners=Object.entries(MODULE_PATHS)
   .filter(([id,patterns])=>modules.some(m=>m.id===id)&&patterns.some(r=>r.test(repositoryPath)))
   .map(([id])=>id).sort();
  return {...h,moduleOwners,status:'NOT_COVERED',reason:moduleOwners.length?
   'HANDLER_REQUIRES_AUTH_NEGATIVE_PERSISTENCE_AND_E2E_PROOF':'NO_MODULE_OWNS_HANDLER'};
 });
 return {kind:'discovered-http-handlers-not-certification',httpUnits:entries.length,
  unownedUnits:entries.filter(e=>!e.moduleOwners.length).length,
  browserE2ECertified:false,productionAuthorized:false,handlers:entries};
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
 result.httpHandlers=buildHandlerInventory(scanNextHandlers(join(root,'app')),QA_MODULES);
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
  ' · http_units_not_certified='+result.httpHandlers.httpUnits+
  ' · unowned_http_units='+result.httpHandlers.unownedUnits+
  ' · evidence=reports/qa-master/route-inventory.json');
 // An unmapped route is an explicit QA debt, never a fabricated PASS.
}
