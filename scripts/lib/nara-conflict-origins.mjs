// Attribute feature collisions without editing, removing or relabeling samples.
import {hash} from './nara-neural-dataset.mjs';
function index(rows){
 if(!Array.isArray(rows))throw Error('CONFLICT_INVALID_ROWS');
 const counts=new Map(),entries=new Map();
 for(const row of rows){
  const values=row?.vector?.values;
  if(!Array.isArray(values)||![0,1].includes(row.label)||!/^[a-f0-9]{64}$/.test(row.group))throw Error('CONFLICT_INVALID_ROW');
  let previous=-1;
  for(const pair of values){
   if(!Array.isArray(pair)||pair.length!==2)throw Error('CONFLICT_NONCANONICAL_VECTOR');
   const [i,v]=pair;
   if(!Number.isInteger(i)||i<=previous||!Number.isFinite(v)||v<=0||v>1)throw Error('CONFLICT_NONCANONICAL_VECTOR');
   previous=i;
  }
  const featureHash=hash(values),key=JSON.stringify([featureHash,row.label,row.group]);
  counts.set(key,(counts.get(key)??0)+1);entries.set(key,{featureHash,label:row.label,group:row.group});
 }
 return {counts,entries};
}
function difference(full,base){
 const delta=new Map();
 for(const [key,n] of base.counts)if((full.counts.get(key)??0)<n)throw Error('CONFLICT_BASE_SAMPLE_REMOVED');
 for(const [key,n] of full.counts){const added=n-(base.counts.get(key)??0);if(added)delta.set(key,added);}
 return delta;
}
export function explainConflictOrigins({base,expanded,recipes}){
 const before=index(base),after=index(expanded),delta=difference(after,before);
 if(!Array.isArray(recipes)||new Set(recipes.map(r=>r.name)).size!==recipes.length)throw Error('CONFLICT_INVALID_RECIPES');
 const parts=recipes.map(r=>{
  if(r.name==='base'||!/^[a-z_]{1,40}$/.test(r.name))throw Error('CONFLICT_INVALID_RECIPE_NAME');
  const data=index(r.rows);return {name:r.name,data,delta:difference(data,before)};
 });
 const reconstructed=new Map();
 for(const p of parts)for(const [key,n] of p.delta)reconstructed.set(key,(reconstructed.get(key)??0)+n);
 if(reconstructed.size!==delta.size||[...delta].some(([key,n])=>reconstructed.get(key)!==n))throw Error('CONFLICT_NONADDITIVE_RECIPES');
 const features=new Map();
 for(const [key,n] of after.counts){const e=after.entries.get(key),v=features.get(e.featureHash)??[0,0];v[e.label]+=n;features.set(e.featureHash,v);}
 const conflicts=[...features].filter(([,labels])=>labels.every(n=>n>0)).map(([featureHash,labels])=>{
  const origins=[];
  for(const source of [{name:'base',counts:before.counts},...parts.map(p=>({name:p.name,counts:p.delta}))]){
   const groups=new Map();
   for(const [key,n] of source.counts){const e=after.entries.get(key);if(e?.featureHash!==featureHash)continue;
    const group=groups.get(e.group)??[0,0];group[e.label]+=n;groups.set(e.group,group);
   }
   for(const [group,counts] of groups)origins.push({recipe:source.name,targetFaqGroup:group,labels:counts});
  }
  return {featureHash,labels,minimumErrors:Math.min(...labels),origins};
 }).sort((a,b)=>a.featureHash.localeCompare(b.featureHash));
 return {version:'nara-conflict-origins-v1',baseRows:base.length,expandedRows:expanded.length,addedRows:expanded.length-base.length,
  exactReconstruction:true,contradictoryVectors:conflicts.length,minimumErrors:conflicts.reduce((n,c)=>n+c.minimumErrors,0),
  conflicts,rowsRemoved:0,labelsChanged:false,trainingPerformed:false,
  limitation:'Origins identify query target FAQ groups, not the negative candidate FAQ. Exact representation collisions do not prove that either public answer is false.'};
}
