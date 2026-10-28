/** Read-only, offline verification of the frozen Front 1 -> Front 6 handoff manifest.
 * This is intentionally narrower than the Front 6 multi-workstream gate: it checks
 * SHA-exact source/destination blob inventories and rejects stale destination heads.
 * No fetch, merge, checkout, mutation, tests, certification or deployment.
 */
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const SHA=/^[a-f0-9]{40}$/;
const PATH=/^(?!\/)(?!.*(?:^|\/)\.\.?\/)(?!.*\\)(?!.*\0)[\w./-]+$/;
const BRANCH=/^(?:detroid|feat\/detroid-chat-[a-z0-9-]+)$/;
const KINDS=new Set(['missing','different','unchanged']);
// Changes outside this exact tool/report subset invalidate the frozen manifest.
// The manifest's source blobs always come from source.commit, never a moving HEAD.
const POST_FREEZE_NONDELIVERY=new Set([
 'docs/detroid/chat-workstreams/01-motor.md',
 'docs/detroid/chat-workstreams/01-handoff-06.json',
 'scripts/detroid-front1-handoff-check.mjs',
 'tests/detroid-front1-handoff-check.test.mjs',
 'scripts/detroid-front1-handoff-manifest.mjs',
 'tests/detroid-front1-handoff-manifest.test.mjs',
]);

function fail(message){throw Error('HANDOFF_MANIFEST_INVALID: '+message);}
function assertSHA(value,what){if(typeof value!=='string'||!SHA.test(value))fail('SHA '+what);}
function assertPath(value){if(typeof value!=='string'||!PATH.test(value)||value.includes('//')||value==='.'||value==='..'||value.endsWith('/.')||value.endsWith('/..'))fail('unsafe path '+String(value));}

/** Validate all manifest claims before touching Git, preserving a fail-closed gate. */
export function validateHandoffManifest(manifest){
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest))fail('object required');
 if(manifest.schemaVersion!==1||manifest.kind!=='detroid_front1_front6_selective_reconciliation')fail('schema/kind');
 if(manifest.status!=='REVIEW_REQUIRED'||manifest.proof?.readyToMerge!==false)fail('certification status');
 for(const side of ['source','destination','base']){
  const item=manifest[side];
  if(!item||typeof item!=='object'||!BRANCH.test(item.branch))fail('branch '+side);
  assertSHA(item.commit,side);
 }
 if(manifest.source.branch===manifest.destination.branch)fail('same branch');
 if(manifest.base.branch!=='detroid'||manifest.source.branch!=='feat/detroid-chat-01-motor'||
    manifest.destination.branch!=='feat/detroid-chat-06-integracion')fail('unexpected workstream');
 const items=[];
 for(const category of ['missing','different','unchanged']){
  const values=manifest[category];if(!Array.isArray(values))fail('array '+category);
  for(const row of values){
   const x=category==='unchanged'?{path:row}:row;
   if(!x||typeof x!=='object')fail('item '+category);
   assertPath(x.path);
   if(category!=='unchanged'){
    assertSHA(x.from,'source blob '+x.path);
    if(typeof x.action!=='string'||!x.action.trim())fail('action '+x.path);
   }
   if(category==='different')assertSHA(x.destination,'destination blob '+x.path);
   items.push({path:x.path,kind:category,sourceBlob:x.from??null,targetBlob:x.destination??null});
  }
 }
 if(new Set(items.map(x=>x.path)).size!==items.length)fail('duplicate path');
 if(!items.length||items.some(x=>!KINDS.has(x.kind)))fail('empty/unknown inventory');
 const p=manifest.proof;
 if(!Number.isSafeInteger(p.changed)||p.changed!==items.length||
    p.same!==manifest.unchanged.length||p.missing!==manifest.missing.length||
    p.divergent!==manifest.different.length)fail('manifest totals');
 return items;
}

/** Git tree maps are read-only snapshots. HEAD drift never implies approval. */
export function inspectHandoff(manifest,{sourceTree,destinationTree,sourceHead,destinationHead,baseHead,sourceMergeBase,destinationMergeBase,sourceChangesSincePinned,sourcePinnedAncestor}){
 const items=validateHandoffManifest(manifest);
 if(!(sourceTree instanceof Map)||!(destinationTree instanceof Map))fail('git tree maps');
 const issues=[],notes=[],results=[];
 const issue=(code,path=null)=>issues.push({code,...(path?{path}:{})});
 const sourcePinned=manifest.source.commit,destPinned=manifest.destination.commit,basePinned=manifest.base.commit;
 for(const [name,head] of Object.entries({sourceHead,destinationHead,baseHead,sourceMergeBase,destinationMergeBase})){
  if(!SHA.test(head??''))issue('MISSING_OR_INVALID_'+name.toUpperCase());
 }
 if(baseHead!==basePinned)issue('BASE_HEAD_CHANGED');
 if(destinationHead!==destPinned)issue('DESTINATION_HEAD_CHANGED');
 if(sourceMergeBase!==basePinned)issue('SOURCE_BASE_DIVERGED');
 if(destinationMergeBase!==basePinned)issue('DESTINATION_BASE_DIVERGED');
 if(sourceHead!==sourcePinned){
  notes.push({code:'SOURCE_HEAD_MOVED_REVALIDATE_FULL_DIFF'});
  if(sourcePinnedAncestor!==true)issue('SOURCE_HISTORY_NOT_VERIFIED');
  if(!Array.isArray(sourceChangesSincePinned)||
     sourceChangesSincePinned.some(path=>typeof path!=='string')){
   issue('SOURCE_DELTA_UNVERIFIED');
  }else{
   for(const path of sourceChangesSincePinned){
    if(!POST_FREEZE_NONDELIVERY.has(path))issue('SOURCE_UNREVIEWED_CHANGE',path);
   }
  }
 }
 for(const item of items){
  const from=sourceTree.get(item.path)??null,to=destinationTree.get(item.path)??null;
  let ok=Boolean(from)&&SHA.test(from);
  if(!ok||item.sourceBlob&&from!==item.sourceBlob)ok=false;
  if(item.kind==='missing'&&to!==null)ok=false;
  if(item.kind==='different'&&to!==item.targetBlob)ok=false;
  if(item.kind==='different'&&to===from)ok=false;
  if(item.kind==='unchanged'&&to!==from)ok=false;
  if(!ok)issue('BLOB_DRIFT',item.path);
  results.push({path:item.path,expected:item.kind,verified:ok});
 }
 return {
  status:issues.length?'BLOCKED':'REVIEW_REQUIRED',
  source:{branch:manifest.source.branch,expected:sourcePinned,observed:sourceHead},
  destination:{branch:manifest.destination.branch,expected:destPinned,observed:destinationHead},
  counts:{total:items.length,unchanged:manifest.unchanged.length,missing:manifest.missing.length,different:manifest.different.length},
  verifiedBlobClaims:results.filter(x=>x.verified).length,
  issues,notes,
  tests:'NOT_RUN',typecheck:'NOT_RUN',build:'NOT_RUN',remoteRls:'NOT_RUN',
  certified:false,readyForPr262:false,canMerge:false,
 };
}

function git(cwd,...args){return execFileSync('git',['-C',cwd,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function tryGit(cwd,...args){try{return git(cwd,...args);}catch{return null;}}
function lookupHead(cwd,name){
 for(const ref of ['refs/remotes/origin/'+name,'refs/heads/'+name]){
  const sha=tryGit(cwd,'rev-parse','--verify',ref+'^{commit}');
  if(sha&&SHA.test(sha))return sha;
 }
 return null;
}
function postFreezeDelta(cwd,pinned,head){
 if(!pinned||!head||!SHA.test(pinned)||!SHA.test(head))return null;
 const output=tryGit(cwd,'diff','--name-only','-z','--diff-filter=ACDMRT',pinned,head);
 return output===null?null:output.split('\0').filter(Boolean);
}
function pinnedAncestor(cwd,pinned,head){
 if(!pinned||!head)return false;
 try{execFileSync('git',['-C',cwd,'merge-base','--is-ancestor',pinned,head],{stdio:'ignore'});return true;}
 catch{return false;}
}
function blobTree(cwd,sha){
 if(!sha)return new Map();
 const output=execFileSync('git',['-C',cwd,'ls-tree','-r','-z',sha],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 const m=new Map();
 for(const record of output.split('\0')){
  if(!record)continue;
  const match=/^[0-7]{6} blob ([a-f0-9]{40})\t([\s\S]*)$/.exec(record);
  if(match)m.set(match[2],match[1]);
 }
 return m;
}
export function inspectLocalHandoff(manifest,cwd=process.cwd()){
 validateHandoffManifest(manifest);
 const repo=resolve(cwd),sourceHead=lookupHead(repo,manifest.source.branch),
  destinationHead=lookupHead(repo,manifest.destination.branch),baseHead=lookupHead(repo,manifest.base.branch);
 return inspectHandoff(manifest,{
  // Validate the contents of the frozen bundle, not the moving working branch.
  sourceTree:blobTree(repo,manifest.source.commit),destinationTree:blobTree(repo,destinationHead),
  sourceHead,destinationHead,baseHead,
  sourceMergeBase:baseHead&&sourceHead?tryGit(repo,'merge-base',baseHead,sourceHead):null,
  destinationMergeBase:baseHead&&destinationHead?tryGit(repo,'merge-base',baseHead,destinationHead):null,
  sourceChangesSincePinned:sourceHead!==manifest.source.commit?postFreezeDelta(repo,manifest.source.commit,sourceHead):[],
  sourcePinnedAncestor:pinnedAncestor(repo,manifest.source.commit,sourceHead),
 });
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const opts=process.argv.slice(2);let repo=process.cwd(),file='docs/detroid/chat-workstreams/01-handoff-06.json';
 for(let i=0;i<opts.length;i+=2){
  if(opts[i]==='--repo'&&opts[i+1])repo=opts[i+1];
  else if(opts[i]==='--manifest'&&opts[i+1])file=opts[i+1];
  else {console.log(JSON.stringify({status:'BLOCKED',reason:'INVALID_ARGUMENTS',certified:false,readyForPr262:false}));process.exit(2);}
 }
 try{
  const manifest=JSON.parse(readFileSync(resolve(repo,file),'utf8'));
  const report=inspectLocalHandoff(manifest,repo);
  console.log(JSON.stringify(report,null,2));
  if(report.status!=='REVIEW_REQUIRED')process.exitCode=2;
 }catch(error){
  console.log(JSON.stringify({status:'BLOCKED',reason:String(error),certified:false,readyForPr262:false}));
  process.exitCode=2;
 }
}
