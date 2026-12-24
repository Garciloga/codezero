// A page that only the server renders translates its own markup there (LocalizedServer), so shipping that copy to the
// browser again wastes the section budget. Strings outside the markup stay: they can travel to a client component as data.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const isSource=file=>/\.tsx?$/.test(file)&&!/\.d\.ts$/.test(file);
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):isSource(e.name)?[path.join(dir,e.name)]:[]);
const directive=(source,name)=>new RegExp(`^\\s*(?:/\\*[\\s\\S]*?\\*/\\s*|//.*\\n\\s*)*['"]use ${name}['"]`).test(source);
const imports=(file,source)=>[...source.matchAll(/(import\s+type\s[^;]*?)?(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].flatMap(match=>{
 if(match[1])return [];
 const base=path.join(path.dirname(file),match[2]);
 const hit=['','.ts','.tsx','/index.ts','/index.tsx'].map(suffix=>base+suffix).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile()&&isSource(f));
 return hit?[hit]:[];
});

/** Every file bundled for the browser: "use client" files and whatever they import. */
export function browserFiles(roots){
 const sources=new Map(roots.flatMap(walk).map(file=>[file,fs.readFileSync(file,'utf8')]));
 const found=new Set(),queue=[...sources].filter(([,source])=>directive(source,'client')).map(([file])=>file);
 while(queue.length){
  const file=queue.pop(),source=sources.get(file);
  if(found.has(file)||source===undefined)continue;
  found.add(file);
  // A server action is called from the browser, never bundled with it; its messages still come back as data.
  if(!directive(source,'server'))queue.push(...imports(file,source));
 }
 return found;
}

const translatedOnServer=new Set(['aria-label','aria-description','aria-valuetext','title','alt','placeholder','label']);
/** Blanks markup text and translated attributes, keeping every other literal of the file. */
export function withoutServerMarkup(file,source){
 if(!file.endsWith('.tsx')||!/localization\/server['"]/.test(source))return source;
 const cuts=[],visit=node=>{
  if(ts.isJsxText(node)&&node.text.trim())cuts.push([node.pos,node.end,'']);
  else if(ts.isJsxAttribute(node)&&translatedOnServer.has(node.name.getText())&&node.initializer&&ts.isStringLiteral(node.initializer))cuts.push([node.initializer.getStart(),node.initializer.end,'""']);
  ts.forEachChild(node,visit);
 };
 visit(ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX));
 return cuts.sort((a,b)=>b[0]-a[0]).reduce((text,[start,end,blank])=>text.slice(0,start)+blank+text.slice(end),source);
}
