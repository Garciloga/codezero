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
function git(...args){
 const output=spawnSync('git',args,{encoding:'utf8',maxBuffer:2*1024*1024});
 return output.status===0?output.stdout.trim():null;
}
function resolveRef(name){
 const direct=git('rev-parse','--verify',name+'^{commit}');
 if(direct)return name;
 const remote='origin/'+name;
 return git('rev-parse','--verify',remote+'^{commit}')?remote:null;
}
export function workstreamPreflight(base,refs=ORBIT_X_REFS){
 if(!/^[a-f0-9]{40}$/i.test(base))throw Error('INVALID_BASE_SHA');
 if(!git('rev-parse','--verify',base+'^{commit}'))throw Error('BASE_NOT_FETCHED');
 const changes={},missing=[],diverged=[];
 for(const [front,name] of Object.entries(refs)){
  const resolved=resolveRef(name);
  if(!resolved){missing.push({front,ref:name});continue;}
  if(git('merge-base','--is-ancestor',base,resolved)===null){
   diverged.push({front,ref:name});continue;
  }
  const diff=git('diff','--name-status','-M',base+'...'+resolved);
  if(diff===null)throw Error('DIFF_UNAVAILABLE_'+front);
  changes[front]=changedPaths(diff);
 }
 const conflicts=overlappingPaths(changes);
 const status=conflicts.length?'CONFLICT':missing.length||diverged.length?'BLOCKED':'PASS';
 return {status,base,refs,changed:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.length])),missing,diverged,conflicts};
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
  for(const item of report.conflicts)console.log('CONFLICT '+item.file+' · '+item.fronts.join(' / '));
 }
 process.exitCode=report.status==='PASS'?0:report.status==='CONFLICT'?1:2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{runCli();}catch(error){console.error('Orbit X preflight error: '+error.message);process.exitCode=2;}
}
