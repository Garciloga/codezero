/** Detroid workstream reconciliation preflight: read-only, offline Git inspection.
 * Does NOT run tests, certify code, fetch refs, merge, or write to a repository.
 * Fetch latest origin/detroid and the five origin/feat/detroid-chat-* refs separately.
 */
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const WORKSTREAMS = Object.freeze([
  ['01-motor','01-motor.md'],
  ['02-capitulos','02-capitulos.md'],
  ['03-competencias','03-competencias.md'],
  ['04-corporativo','04-corporativo.md'],
  ['05-experiencia','05-experiencia.md'],
]);
const REPORT_DIR='docs/detroid/chat-workstreams/';
const SENSITIVE=/^(?:package(?:-lock)?\.json|next\.config\.[^/]+|tsconfig\.json|\.github\/|supabase\/migrations\/|supabase\/local_qa_drafts\/|app\/api\/)/;

export function assessWorkstreams({base,entries}){
  if(typeof base!=='string'||!base.trim()||!Array.isArray(entries))throw Error('INVALID_GATE_INPUT');
  const issues=[],fileOwners=new Map(),streams=[];
  for(const [id,reportName] of WORKSTREAMS){
    const item=entries.find(entry=>entry?.id===id);
    if(!item?.head){issues.push({kind:'MISSING_BRANCH',id});streams.push({id,status:'BLOCKED',head:null,commits:0});continue;}
    const files=Array.isArray(item.files)?[...new Set(item.files)]:[];
    const blockers=[];
    if(item.mergeBase!==base)blockers.push('DIVERGED_FROM_DETROID_BASE');
    if(!Number.isSafeInteger(item.commits)||item.commits<1)blockers.push('NO_SOURCE_COMMITS');
    const reportPath=REPORT_DIR+reportName;
    if(item.reportPresent!==true || !files.includes(reportPath))blockers.push('MISSING_SOURCE_REPORT');
    if(!files.some(file=>file!==reportPath))blockers.push('NO_IMPLEMENTATION_DIFF');
    for(const file of files){
      if(typeof file!=='string'||file.startsWith('/')||file.includes('..')){blockers.push('UNSAFE_DIFF_PATH');continue;}
      if(file.startsWith(REPORT_DIR))continue;
      const owners=fileOwners.get(file)??[];owners.push(id);fileOwners.set(file,owners);
      if(SENSITIVE.test(file))issues.push({kind:'SENSITIVE_CHANGE_REVIEW',id,path:file});
    }
    for(const kind of [...new Set(blockers)])issues.push({kind,id});
    streams.push({id,head:item.head,commits:item.commits,files:files.length,status:blockers.length?'BLOCKED':'PENDING_CROSS_REVIEW'});
  }
  for(const [path,owners] of fileOwners)if(owners.length>1)issues.push({kind:'FILE_OVERLAP',path,owners});
  const canStartControlledReconciliation=issues.length===0 && streams.every(s=>s.status==='PENDING_CROSS_REVIEW');
  return {
    status:canStartControlledReconciliation?'REVIEW_REQUIRED':'BLOCKED',
    base,streams,issues,canStartControlledReconciliation,
    tests:'NOT_RUN',typecheck:'NOT_RUN',build:'NOT_RUN',browser:'NOT_RUN',remoteAuthRls:'NOT_RUN',
    certified:false,readyForPr262:false,
  };
}

function git(cwd,...args){
  return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}
function maybe(cwd,...args){try{return git(cwd,...args);}catch{return null;}}
export function inspectLocalGit(cwd=process.cwd()){
  const root=resolve(cwd);
  const base=maybe(root,'rev-parse','--verify','refs/remotes/origin/detroid')
    ??maybe(root,'rev-parse','--verify','refs/heads/detroid');
  if(!base)throw Error('DETROID_BASE_REF_MISSING: fetch origin/detroid first');
  const entries=WORKSTREAMS.map(([id,report])=>{
    const ref='refs/remotes/origin/feat/detroid-chat-'+id;
    const head=maybe(root,'rev-parse','--verify',ref);
    if(!head)return {id,head:null};
    const mergeBase=maybe(root,'merge-base',base,head);
    const count=maybe(root,'rev-list','--count',base+'..'+head);
    const changed=maybe(root,'diff','--name-only','--diff-filter=ACDMRT',base,head);
    const files=changed?changed.split('\n').filter(Boolean):[];
    const reportPath=REPORT_DIR+report;
    const reportPresent=maybe(root,'cat-file','-e',head+':'+reportPath)!==null;
    return {id,head,mergeBase,commits:count===null?null:Number(count),files,reportPresent};
  });
  return assessWorkstreams({base,entries});
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const result=inspectLocalGit(process.argv[2]??process.cwd());
    console.log(JSON.stringify(result,null,2));
    if(result.status!=='REVIEW_REQUIRED')process.exitCode=2;
  }catch(error){
    console.error(JSON.stringify({status:'BLOCKED',reason:String(error),certified:false,readyForPr262:false}));
    process.exitCode=2;
  }
}
