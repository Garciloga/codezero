/**
 * Re-anchors Nara's static code evidence (docs/nara) after the cited files change.
 *
 * Only the position is refreshed: file SHA and line number, and only when the recorded excerpt still exists word for
 * word. If the cited code changed, nothing is written for that entry: it is listed so a person re-reads it.
 *
 *   node scripts/nara-evidence-reanchor.mjs          lists what would change
 *   node scripts/nara-evidence-reanchor.mjs --write  writes the safe updates
 */
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const blobSha=source=>createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
const LIMIT=350;

/** Returns the new 1-based line of an unchanged excerpt, or null when it is gone. Ties keep the nearest line. */
export function locate(lines,excerpt,previous,needle=''){
 const hits=[];
 lines.forEach((line,i)=>{const text=line.trim();if(text.slice(0,LIMIT)===excerpt&&text.includes(needle))hits.push(i+1);});
 return hits.sort((a,b)=>Math.abs(a-previous)-Math.abs(b-previous))[0]??null;
}
export function reanchor(node,read,report=[]){
 if(Array.isArray(node)){for(const item of node)reanchor(item,read,report);return report;}
 if(!node||typeof node!=='object')return report;
 const excerptKey=['exactExcerpt','sourceExcerpt'].find(k=>typeof node[k]==='string');
 const lineKey=['matchedLine','line'].find(k=>Number.isInteger(node[k]));
 if(typeof node.path==='string'&&typeof node.blobSha==='string'&&excerptKey&&lineKey){
  const source=read(node.path);
  if(source===null)report.push({state:'missing_file',path:node.path,line:node[lineKey],excerpt:node[excerptKey]});
  else{
   const sha=blobSha(source),line=locate(source.split('\n'),node[excerptKey],node[lineKey],node.needle);
   if(line===null)report.push({state:'review',path:node.path,line:node[lineKey],needle:node.needle,excerpt:node[excerptKey]});
   else if(sha!==node.blobSha||line!==node[lineKey]){node.blobSha=sha;node[lineKey]=line;report.push({state:'moved',path:node.path,line});}
  }
 }
 for(const value of Object.values(node))reanchor(value,read,report);
 return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const root=fileURLToPath(new URL('..',import.meta.url)),dir=join(root,'docs/nara'),write=process.argv.includes('--write');
 const read=path=>existsSync(join(root,path))?readFileSync(join(root,path),'utf8'):null;
 let pending=0;
 for(const name of readdirSync(dir).filter(n=>n.endsWith('.json'))){
  const raw=readFileSync(join(dir,name),'utf8');
  if(!raw.includes('"blobSha"'))continue;
  const data=JSON.parse(raw),report=reanchor(data,read),moved=report.filter(r=>r.state==='moved').length,review=report.filter(r=>r.state!=='moved');
  if(!report.length)continue;
  pending+=review.length;
  console.log(`${name}: ${moved} moved, ${review.length} to review`);
  for(const r of review)console.log(`  ${r.state} ${r.path}:${r.line} ${r.needle?'['+r.needle+'] ':''}${r.excerpt}`);
  if(write&&moved){const indent=raw.match(/\n([ \t]+)"/)?.[1];writeFileSync(join(dir,name),JSON.stringify(data,null,indent??0)+(raw.endsWith('\n')?'\n':''));}
 }
 if(pending){console.log(`${pending} excerpts changed: read the current code before updating them.`);process.exitCode=1;}
}
