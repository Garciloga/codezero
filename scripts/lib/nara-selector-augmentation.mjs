// Offline feature dropout: derive sparse variations only from public training rows.
import {seededRandom} from '../../lib/nara/neural-network.mjs';
export function augmentSelectorVectors(rows,{seed=717,copies=2,dropRate=0.35}={}){
 if(!Array.isArray(rows)||!rows.length||!Number.isSafeInteger(seed)||!Number.isInteger(copies)||copies<1||copies>4||
    !Number.isFinite(dropRate)||dropRate<=0||dropRate>=0.8)throw Error('INVALID_SELECTOR_AUGMENTATION');
 const random=seededRandom(seed),output=[];
 for(const row of rows){
  const values=row?.vector?.values;
  if(!Array.isArray(values)||!values.length||values.some(v=>!Array.isArray(v)||v.length!==2||!Number.isInteger(v[0])||v[0]<0||v[0]>=4096||!Number.isFinite(v[1])||v[1]<=0)||
     new Set(values.map(v=>v[0])).size!==values.length||!Number.isInteger(row.label)||row.label<0)
    throw Error('INVALID_SELECTOR_AUGMENTATION_ROW');
  // Do not mutate training vectors or validation rows.
  output.push({...row,vector:{...row.vector,values:values.map(v=>[...v])},augmentation:'original'});
  for(let copy=0;copy<copies;copy++){
   let kept=values.filter(()=>random()>=dropRate);
   if(kept.length<Math.min(2,values.length))kept=values;
   const norm=Math.sqrt(kept.reduce((sum,[,value])=>sum+value*value,0));
   output.push({...row,vector:{...row.vector,values:kept.map(([i,value])=>[i,value/norm])},augmentation:'feature-dropout'});
  }
 }
 return output;
}
