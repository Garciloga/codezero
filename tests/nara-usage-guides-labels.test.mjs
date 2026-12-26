/**
 * Every «quoted» button, heading or message in a usage guide must exist, word for word, in the
 * application source (app/, components/ or lib/). Guards against guides drifting away from the real screens.
 * It proves the text exists in code, not that the screen is enabled or that a person sees it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {usageGuides} from '../lib/public-usage-guides.ts';

const root=new URL('..',import.meta.url).pathname;
const EXT=/\.(?:tsx?|mjs|js|json)$/;
function collect(dir,out=[]){
 for(const entry of readdirSync(dir)){
  const full=join(dir,entry);
  if(full.includes('/usage-guides')||entry==='node_modules'||entry.startsWith('.'))continue;
  const info=statSync(full);
  if(info.isDirectory())collect(full,out);
  else if(EXT.test(entry)&&info.size<2_000_000)out.push(full);
 }
 return out;
}
const norm=text=>text.replace(/‑/g,'-').replace(/\s+/g,' ').toLowerCase();

test('every quoted label in the guides exists in the real screens',()=>{
 const source=norm([...collect(join(root,'app')),...collect(join(root,'components')),...collect(join(root,'lib'))].map(f=>readFileSync(f,'utf8')).join('\n'));
 const missing=new Set();
 for(const g of usageGuides){
  const text=[g.title,g.summary,...g.faqs.flatMap(f=>[f.q,f.a]),...g.sections.flatMap(s=>[s.heading,...(s.steps??[]),...(s.paragraphs??[])])].join('\n');
  for(const m of text.matchAll(/«([^»]{3,90})»/g)){
   const label=norm(m[1]).replace(/[ …→.]+$/,'');
   if(!source.includes(label))missing.add(`${g.slug}: «${m[1]}»`);
  }
 }
 assert.deepEqual([...missing],[],'labels that are not in the app source');
});
