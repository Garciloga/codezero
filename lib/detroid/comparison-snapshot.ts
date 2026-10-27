/** Stable, immutable fingerprint for two read snapshots of a trusted JSON attempt.
 * This is a race detector, NOT a database transaction or authorization boundary.
 * All keys, including server-added policy metadata, are included; object key order
 * is normalized while command array order is preserved. Unsupported types fail closed.
 */
const MAX_DEPTH=64;
const MAX_ENTRIES=100_000;
const MAX_FINGERPRINT_LENGTH=32_000_000;

export function comparisonSnapshot(value:unknown):string{
 let visited=0;
 const ancestors=new Set<object>();
 function encode(item:unknown,depth:number):unknown{
  if(depth>MAX_DEPTH||++visited>MAX_ENTRIES)throw Error('COMPARISON_SNAPSHOT_LIMIT');
  if(item===null||typeof item==='string'||typeof item==='boolean')return item;
  if(typeof item==='number'){
   if(!Number.isFinite(item))throw Error('INVALID_COMPARISON_SNAPSHOT');
   return item;
  }
  if(typeof item!=='object')throw Error('INVALID_COMPARISON_SNAPSHOT');
  if(ancestors.has(item))throw Error('INVALID_COMPARISON_SNAPSHOT');
  const prototype=Object.getPrototypeOf(item);
  if(!Array.isArray(item)&&prototype!==Object.prototype&&prototype!==null)throw Error('INVALID_COMPARISON_SNAPSHOT');
  ancestors.add(item);
  try{
   if(Array.isArray(item)){
    if(Object.keys(item).length!==item.length)throw Error('INVALID_COMPARISON_SNAPSHOT');
    const elements:Array<unknown>=[];
    for(let i=0;i<item.length;i++){
     if(!Object.hasOwn(item,i))throw Error('INVALID_COMPARISON_SNAPSHOT');
     elements.push(encode(item[i],depth+1));
    }
    return ['array',elements];
   }
   const entries=Object.keys(item).sort().map(key=>[key,encode((item as Record<string,unknown>)[key],depth+1)]);
   return ['object',entries];
  }finally{ancestors.delete(item);}
 }
 const serialized=JSON.stringify(encode(value,0));
 if(serialized.length>MAX_FINGERPRINT_LENGTH)throw Error('COMPARISON_SNAPSHOT_LIMIT');
 return serialized;
}
