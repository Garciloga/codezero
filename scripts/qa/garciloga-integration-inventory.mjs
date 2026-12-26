import {spawnSync} from 'node:child_process';
import {writeFileSync,mkdirSync} from 'node:fs';
const target=process.argv[2]??'origin/release/zona-de-abordaje-20261013';
const git=(...args)=>{const r=spawnSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});if(r.status!==0)throw Error(r.stderr||'git failed');return r.stdout.trim();};
const source=git('rev-parse','HEAD'),destination=git('rev-parse','--verify','--end-of-options',target+'^{commit}');
const base=git('merge-base',source,destination);
// Writes Git objects only; never checks out, merges into, or updates a branch.
const merge=spawnSync('git',['merge-tree','--write-tree','--name-only','--no-messages',source,destination],{encoding:'utf8',maxBuffer:16*1024*1024});
if(![0,1].includes(merge.status))throw Error(merge.stderr||'merge-tree failed');
const lines=merge.stdout.trim().split('\n');const tree=lines.shift();
const conflicts=lines.filter(Boolean).map(path=>({path,area:path.includes('localization')?'translations':/support|ticket/.test(path)?'support':/bi\/|business-intelligence/.test(path)?'analytics':/supabase|workspace|permissions/.test(path)?'data-permissions':'shared',resolution:'pending-review'}));
const report={scope:'Local integration inventory; not a merged candidate or release certification',source,destination,target,base,divergence:git('rev-list','--left-right','--count',source+'...'+destination).split(/\s+/).map(Number),conflictCount:conflicts.length,conflicts,mergeTree:tree,mergeable:merge.status===0,branchModified:false,deploymentAuthorized:false};
mkdirSync('reports/release/cycle-08',{recursive:true});writeFileSync('reports/release/cycle-08/integration.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({source,destination,conflictCount:conflicts.length,mergeable:report.mergeable,branchModified:false}));
