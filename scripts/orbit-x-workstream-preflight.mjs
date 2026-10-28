/**
 * Orbit X integration preflight — read-only and GitHub-Actions-free.
 * Compare four independent workstreams against their common parent SHA
 * before proposing ANY cherry-pick or merge. Never changes refs or files.
 *
 * node scripts/orbit-x-workstream-preflight.mjs --base <40-hex-sha> [--json]
 */
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export const ORBIT_X_REFS=Object.freeze({
 master:'feat/orbit-x-integral-20261028',
 design:'feat/orbit-x-f1-design-system',
 prisma:'feat/orbit-x-f2-prisma-experience',
 mobile:'feat/orbit-x-f3-mobile-android'
});

/** Includes BOTH paths of renamed/copied files and removed files too. */
export function changedPaths(nameStatus){
 const paths=new Set();
 for(const line of nameStatus.split(/\r?\n/)){
  if(!line.trim())continue;
  const [status,...names]=line.split('\t');
  if(!/^(?:A|C\d*|D|M|R\d*|T|U)$/.test(status)||!names.length)throw Error('INVALID_GIT_DIFF');
  for(const path of names)if(path)paths.add(path);
 }
 return [...paths].sort();
}
export function overlappingPaths(sets){
 const owners=new Map();
 for(const [front,files] of Object.entries(sets)){
  for(const file of new Set(files)){
   const present=owners.get(file)??[];
   present.push(front);owners.set(file,present);
  }
 }
 return [...owners].filter(([,fronts])=>fronts.length>1)
  .map(([file,fronts])=>({file,fronts:fronts.sort()}))
  .sort((a,b)=>a.file.localeCompare(b.file));
}
/** Static cross-file integration risks, even if no filename is shared.
 * Warnings are review prompts, never evidence of failing runtime behavior. */
export function integrationWarnings(changes){
 const has=(front,re)=>(changes[front]??[]).some(file=>re.test(file));
 const risks=[];
 if(has('design',/\.(?:css|tsx)$/)&&has('mobile',/\.css$/))
  risks.push({code:'CSS_CASCADE_REVIEW',detail:'Review global theme, layout and mobile viewport rules together in light and dark modes.'});
 if(has('mobile',/(?:vivo-shell|mobile-tabs|orbit-navigation)\.tsx$/)&&has('master',/^app\/analytics\//))
  risks.push({code:'ANALYTICS_NAVIGATION_SMOKE',detail:'Verify authorized Analytics tabs, filters and exports remain reachable in the mobile shell.'});
 if(has('prisma',/app\/components\/detroid\/experience\//)&&has('mobile',/(?:mobile-viewport|mobile-shell|mobile-nav|orbit-navigation)/))
  risks.push({code:'PRISMA_MOBILE_INTERACTION',detail:'Verify minimap/zoom and safe-area behavior together in mobile browser and Android WebView.'});
 return risks;
}

function git(...args){
 const output=spawnSync('git',args,{encoding:'utf8',maxBuffer:2*1024*1024});
 return output.status===0?output.stdout.trim():null;
}
/** An integration gate must use remote branch evidence, not a local branch
 * that might be stale or contain unpublished work. The caller first fetches
 * origin; an absent remote ref is BLOCKED, never silently substituted. */
function resolveRef(name){
 const remote='refs/remotes/origin/'+name;
 const remoteSha=git('rev-parse','--verify',remote+'^{commit}');
 return remoteSha?{name:remote,sha:remoteSha}:null;
}
export function workstreamPreflight(base,refs=ORBIT_X_REFS){
 if(!/^[a-f0-9]{40}$/i.test(base))throw Error('INVALID_BASE_SHA');
 if(!git('rev-parse','--verify',base+'^{commit}'))throw Error('BASE_NOT_FETCHED');
 const changes={},missing=[],diverged=[],resolvedHeads={};
 for(const [front,name] of Object.entries(refs)){
  const resolved=resolveRef(name);
  if(!resolved){missing.push({front,ref:name});continue;}
  // Pin each analysis to the immutable SHA actually fetched, never a moving
  // branch name that another parallel worker could advance mid-check.
  resolvedHeads[front]={requested:name,source:resolved.name,sha:resolved.sha};
  if(git('merge-base','--is-ancestor',base,resolved.sha)===null){
   diverged.push({front,ref:name,sha:resolved.sha});continue;
  }
  const diff=git('diff','--name-status','-M',base+'...'+resolved.sha);
  if(diff===null)throw Error('DIFF_UNAVAILABLE_'+front);
  changes[front]=changedPaths(diff);
 }
 // Branches may have synced with the master after their common launch SHA.
 // Their shared master commits are NOT independent changes or merge conflicts.
 // Compare every pair from its most recent UNIQUE merge-base, pinned to SHAs.
 const conflictOwners=new Map(),pairwiseBases={},ambiguousBases=[];
 const heads=Object.entries(resolvedHeads);
 if(!missing.length&&!diverged.length)for(let i=0;i<heads.length;i++){
  for(let j=i+1;j<heads.length;j++){
   const [left,first]=heads[i],[right,second]=heads[j];
   const pair=left+':'+right;
   const bases=git('merge-base','--all',first.sha,second.sha)?.split(/\r?\n/).filter(Boolean)??[];
   if(bases.length!==1){ambiguousBases.push(pair);continue;}
   const ancestor=bases[0];pairwiseBases[pair]=ancestor;
   const leftDiff=git('diff','--name-status','-M',ancestor,first.sha);
   const rightDiff=git('diff','--name-status','-M',ancestor,second.sha);
   if(leftDiff===null||rightDiff===null){ambiguousBases.push(pair);continue;}
   const pairConflicts=overlappingPaths({[left]:changedPaths(leftDiff),[right]:changedPaths(rightDiff)});
   for(const item of pairConflicts){
    const parties=conflictOwners.get(item.file)??new Set();
    for(const front of item.fronts)parties.add(front);
    conflictOwners.set(item.file,parties);
   }
  }
 }
 const conflicts=[...conflictOwners].map(([file,fronts])=>({file,fronts:[...fronts].sort()}))
  .sort((a,b)=>a.file.localeCompare(b.file));
 const warnings=integrationWarnings(changes);
 const status=missing.length||diverged.length||ambiguousBases.length?'BLOCKED':conflicts.length?'CONFLICT':'FILE_DISJOINT';
 return {status,base,refs,resolvedHeads,pairwiseBases,ambiguousBases,
  changed:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.length])),
  missing,diverged,conflicts,warnings,
  caveat:'Pairwise file-disjointness is not a successful merge, typecheck or runtime acceptance. Run full integration tests before merging.'};
}
function runCli(){
 const args=process.argv.slice(2);
 let base='',json=false;
 for(let i=0;i<args.length;i++){
  if(args[i]==='--base')base=args[++i]??'';
  else if(args[i]==='--json')json=true;
  else throw Error('INVALID_ARGUMENT_'+args[i]);
 }
 const report=workstreamPreflight(base);
 if(json)console.log(JSON.stringify(report,null,2));
 else{
  console.log('Orbit X integration: '+report.status+' · base '+report.base);
  for(const [front,n] of Object.entries(report.changed))console.log(front+': '+n+' touched paths');
  for(const item of report.missing)console.log('BLOCKED missing '+item.front+': '+item.ref);
  for(const item of report.diverged)console.log('BLOCKED diverged '+item.front+': '+item.ref);
  for(const pair of report.ambiguousBases)console.log('BLOCKED ambiguous merge-base '+pair);
  for(const item of report.conflicts)console.log('CONFLICT '+item.file+' · '+item.fronts.join(' / '));
  for(const item of report.warnings)console.log('REVIEW '+item.code+' · '+item.detail);
 }
 process.exitCode=report.status==='FILE_DISJOINT'?0:report.status==='CONFLICT'?1:2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{runCli();}catch(error){console.error('Orbit X preflight error: '+error.message);process.exitCode=2;}
}
