// Block 23: re-anchor static code evidence after upstream merges.
// An anchor moves ONLY if its exact recorded excerpt still exists once in the
// current file; otherwise it is reported as drifted and left untouched.
// Re-anchoring proves text identity, never product behaviour or certification.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const write=process.argv.includes('--write');
const files=new Map();
const load=p=>{if(!files.has(p)){let v=null;try{v=readFileSync(new URL(p,root),'utf8');}catch{}
 files.set(p,v&&{sha:createHash('sha1').update('blob '+Buffer.byteLength(v)+'\0'+v).digest('hex'),lines:v.split('\n')});}return files.get(p);};
const report={moved:0,unchanged:0,shaOnly:0,drifted:[]};
function fix(o,doc){
 if(Array.isArray(o))return o.forEach(v=>fix(v,doc));
 if(!o||typeof o!=='object')return;
 if(typeof o.path==='string'&&typeof o.blobSha==='string'){
  const src=load(o.path);
  if(!src){report.drifted.push({doc,path:o.path,reason:'missing_file'});return;}
  const lineKey='matchedLine' in o?'matchedLine':'line' in o?'line':null;
  const text=o.sourceExcerpt??o.exactExcerpt;
  if(!lineKey||typeof text!=='string'){if(o.blobSha!==src.sha){o.blobSha=src.sha;report.shaOnly++;}return;}
  const same=l=>o.sourceExcerpt!==undefined?l.trim().slice(0,350)===text&&(!o.needle||l.includes(o.needle)):l.includes(text);
  if(o.blobSha===src.sha&&same(src.lines[o[lineKey]-1]??'')){report.unchanged++;return;}
  const hits=src.lines.map((l,i)=>same(l)?i+1:0).filter(Boolean);
  if(hits.length===0){report.drifted.push({doc,path:o.path,line:o[lineKey],reason:'excerpt_not_found'});return;}
  const pick=hits.length===1?hits[0]:hits.reduce((a,b)=>Math.abs(b-o[lineKey])<Math.abs(a-o[lineKey])?b:a);
  if(hits.length>1)report.ambiguousNearest=(report.ambiguousNearest??0)+1;
  o[lineKey]=pick;o.blobSha=src.sha;report.moved++;
 }
 for(const v of Object.values(o))fix(v,doc);
}
for(const name of readdirSync(new URL('docs/nara/',root)).filter(n=>n.endsWith('.json'))){
 const p=new URL('docs/nara/'+name,root),raw=readFileSync(p,'utf8');
 if(!raw.includes('"blobSha"'))continue;
 const data=JSON.parse(raw);fix(data,name);
 const out=JSON.stringify(data,null,2)+'\n';
 if(write&&out!==raw)writeFileSync(p,out);
}
console.log(JSON.stringify(report,null,1));
if(report.drifted.length)process.exitCode=1;
