/** Deterministic, read-only generator for the Front 1 -> Front 6 handoff manifest.
 * It derives the inventory from Git trees instead of hand edits, keeps reviewed
 * actions/reasons from the previous manifest and flags every changed blob for a
 * fresh review. It never fetches, merges, checks out, certifies or approves.
 * Output always stays REVIEW_REQUIRED with readyToMerge:false; the separate
 * detroid-front1-handoff-check.mjs gate validates the result.
 */
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateHandoffManifest} from './detroid-front1-handoff-check.mjs';

const SHA=/^[a-f0-9]{40}$/;
export const MANIFEST_PATH='docs/detroid/chat-workstreams/01-handoff-06.json';
const DEFAULT_GUARDRAILS=[
 'Read destination ref again before writes; abort when HEAD or any destination blob SHA differs.',
 'Apply only on feature branch feat/detroid-chat-06-integracion by owning integration workstream.',
 'Do not edit detroid, main, public routes, PostgreSQL/RLS, Stripe or production.',
 'All scenarios remain immutable simulation rules; never issue certificates automatically.',
 'Run complete Next typecheck, build, all relevant tests, auth/tenant RLS and Android/web QA before integration approval.',
 'No files were copied or merged by creating this manifest.',
];

function defaultAction(kind,path){
 if(path===MANIFEST_PATH)return {action:'PRESERVE_AS_PROVENANCE_ONLY',reason:'This frozen manifest is not a source artifact for runtime integration.'};
 if(kind==='different')return {action:'RECONCILE_AFTER_REVIEW',reason:'Destination holds a different blob; diff both sides and preserve unrelated front6 work.'};
 if(path.startsWith('tests/'))return {action:'IMPORT_TEST_AFTER_REVIEW',reason:'Regression for front1 code; import together with the code it covers.'};
 if(path.startsWith('docs/'))return {action:'COPY_AS_REPORT',reason:'Handoff provenance only.'};
 if(path.startsWith('scripts/'))return {action:'PRESERVE_AS_TOOLING',reason:'Handoff tooling; not runtime code.'};
 return {action:'IMPORT_AFTER_REVIEW',reason:'New front1 module absent in destination.'};
}

/** Pure: classify base..source changes against the destination tree.
 * `changes` = [{path,sourceBlob,destinationBlob|null}]; deleted source paths are rejected
 * because a deletion cannot be expressed safely by this manifest schema.
 */
export function buildHandoffManifest({previous,source,destination,base,changes,generatedAt}){
 for(const [n,v] of Object.entries({source,destination,base}))if(!SHA.test(v??''))throw Error('HANDOFF_GENERATOR_INVALID: '+n);
 if(!Array.isArray(changes)||!changes.length)throw Error('HANDOFF_GENERATOR_INVALID: empty change set');
 if(typeof generatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(generatedAt))throw Error('HANDOFF_GENERATOR_INVALID: generatedAt');
 const prior=new Map();
 if(previous){
  for(const kind of ['missing','different'])for(const row of previous[kind]??[])prior.set(row.path,{kind,...row});
 }
 const seen=new Set(),out={missing:[],different:[],unchanged:[]},rereview=[];
 for(const c of [...changes].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)){
  if(seen.has(c.path))throw Error('HANDOFF_GENERATOR_INVALID: duplicate '+c.path);
  seen.add(c.path);
  if(!SHA.test(c.sourceBlob??''))throw Error('HANDOFF_GENERATOR_INVALID: source deletion or bad blob '+c.path);
  if(c.destinationBlob!==null&&!SHA.test(c.destinationBlob??''))throw Error('HANDOFF_GENERATOR_INVALID: destination blob '+c.path);
  const kind=c.destinationBlob===null?'missing':c.destinationBlob===c.sourceBlob?'unchanged':'different';
  if(kind==='unchanged'){out.unchanged.push(c.path);continue;}
  const old=prior.get(c.path);
  let {action,reason}=defaultAction(kind,c.path);
  if(old&&old.kind===kind){
   action=old.action;reason=old.reason;
   if(old.from!==c.sourceBlob&&c.path!==MANIFEST_PATH){
    reason='SOURCE BLOB CHANGED SINCE PREVIOUS MANIFEST ('+old.from.slice(0,7)+' -> '+c.sourceBlob.slice(0,7)+'); re-review required. Previous note: '+old.reason.replace(/^SOURCE BLOB CHANGED SINCE PREVIOUS MANIFEST \([0-9a-f]{7} -> [0-9a-f]{7}\); re-review required\. Previous note: /,'');
    rereview.push(c.path);
   }
  }
  const row={path:c.path,from:c.sourceBlob,action,reason};
  if(kind==='different')row.destination=c.destinationBlob;
  out[kind].push(row);
 }
 const manifest={
  schemaVersion:1,kind:'detroid_front1_front6_selective_reconciliation',generatedAt,status:'REVIEW_REQUIRED',
  repository:'Garciloga/codezero',
  source:{branch:'feat/detroid-chat-01-motor',commit:source},
  destination:{branch:'feat/detroid-chat-06-integracion',commit:destination},
  base:{branch:'detroid',commit:base},
  proof:{method:'Generated from local Git trees by scripts/detroid-front1-handoff-manifest.mjs',
   changed:changes.length,same:out.unchanged.length,missing:out.missing.length,divergent:out.different.length,
   rereview,CI:'NOT_VERIFIED',runtime:'NOT_VERIFIED',rls:'NOT_VERIFIED',readyToMerge:false},
  missing:out.missing,different:out.different,unchanged:out.unchanged,
  guardrails:Array.isArray(previous?.guardrails)&&previous.guardrails.length?previous.guardrails:DEFAULT_GUARDRAILS,
 };
 validateHandoffManifest(manifest);
 return manifest;
}

function git(repo,args){return execFileSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:64<<20});}
function revParse(repo,ref){const v=git(repo,['rev-parse','--verify','--quiet',ref+'^{commit}']).trim();if(!SHA.test(v))throw Error('HANDOFF_GENERATOR_REF '+ref);return v;}
function tree(repo,commit){
 const map=new Map();
 for(const entry of git(repo,['ls-tree','-r','-z',commit]).split('\0').filter(Boolean)){
  const [meta,path]=entry.split('\t');const [, type,sha]=meta.split(' ');
  if(type==='blob')map.set(path,sha);
 }
 return map;
}

/** Read-only Git wrapper. Changed paths are base..source by merge base. */
export function generateFromGit({repo,sourceRef,destinationRef,baseRef,previous,generatedAt}){
 const source=revParse(repo,sourceRef),destination=revParse(repo,destinationRef),base=revParse(repo,baseRef);
 const mb=git(repo,['merge-base',base,source]).trim();
 if(mb!==base)throw Error('HANDOFF_GENERATOR_SOURCE_NOT_ON_BASE');
 const paths=git(repo,['diff','--name-only','-z','--no-renames',base,source]).split('\0').filter(Boolean);
 const s=tree(repo,source),d=tree(repo,destination);
 const changes=paths.map(path=>({path,sourceBlob:s.get(path)??null,destinationBlob:d.get(path)??null}));
 return buildHandoffManifest({previous,source,destination,base,changes,generatedAt});
}

function arg(name,fallback){const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback;}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const repo=resolve(arg('repo',resolve(fileURLToPath(import.meta.url),'../..')));
 const manifestFile=resolve(repo,arg('manifest',MANIFEST_PATH));
 let previous=null;try{previous=JSON.parse(readFileSync(manifestFile,'utf8'));}catch{previous=null;}
 const manifest=generateFromGit({repo,previous,
  sourceRef:arg('source','refs/remotes/origin/feat/detroid-chat-01-motor'),
  destinationRef:arg('destination','refs/remotes/origin/feat/detroid-chat-06-integracion'),
  baseRef:arg('base','refs/remotes/origin/detroid'),
  generatedAt:arg('date',new Date().toISOString().slice(0,10))});
 const text=JSON.stringify(manifest,null,2)+'\n';
 if(process.argv.includes('--write'))writeFileSync(manifestFile,text);else process.stdout.write(text);
}
