/**
 * Read-only cross-front import check. Resolves relative TypeScript/JS/CSS imports
 * against the virtual file tree formed by four disjoint Git branches.
 *
 * Does not checkout, cherry-pick, merge or deploy.
 * node scripts/orbit-x-crossfront-imports.mjs --base <shared-40hex-sha> [--json]
 */
import ts from 'typescript';
import {posix} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {workstreamPreflight} from './orbit-x-workstream-preflight.mjs';

const SOURCE=/\.(?:[cm]?[jt]sx?|css)$/i;
const MAX_OUTPUT=8*1024*1024;
const SOURCE_GLOBS=['*.ts','*.tsx','*.mts','*.cts','*.js','*.jsx','*.mjs','*.cjs','*.css'];
function git(...args){
 const result=spawnSync('git',args,{encoding:'utf8',maxBuffer:MAX_OUTPUT});
 return result.status===0?result.stdout:null;
}
function requiredGit(...args){
 const out=git(...args);
 if(out===null)throw Error('GIT_READ_FAILED_'+args[0]);
 return out;
}
/** Parse only literal static imports/re-exports and literal import()/require(). */
export function relativeImports(source,filename){
 if(/\.css$/i.test(filename)){
  // CSS is outside the TypeScript AST. Inspect local @import rules but never
  // treat comment examples or external URLs as repository dependencies.
  const clean=source.replace(/\/\*[\s\S]*?\*\//g,'');
  const found=new Set();
  for(const m of clean.matchAll(/@import\s+(?:url\(\s*)?(?:["'](\.[^"']+)["']|(\.[^\s)]+))\s*\)?/gi))
   found.add(m[1]??m[2]);
  return [...found].sort();
 }
 const kind=/\.tsx$|\.jsx$/i.test(filename)?ts.ScriptKind.TSX:ts.ScriptKind.TS;
 const file=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,kind);
 const imports=new Set();
 const add=node=>{
  if(node&&ts.isStringLiteralLike(node)&&node.text.startsWith('.'))imports.add(node.text);
 };
 const visit=node=>{
  if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))add(node.moduleSpecifier);
  if(ts.isCallExpression(node)&&node.arguments.length===1){
   const callee=node.expression;
   if(callee.kind===ts.SyntaxKind.ImportKeyword||ts.isIdentifier(callee)&&callee.text==='require')add(node.arguments[0]);
  }
  ts.forEachChild(node,visit);
 };
 visit(file);
 return [...imports].sort();
}
/** No filesystem access; targets resolved against the virtual merged file set. */
export function importCandidates(importer,specifier){
 if(!specifier.startsWith('.'))return [];
 const clean=specifier.split(/[?#]/,1)[0];
 const path=posix.normalize(posix.join(posix.dirname(importer),clean));
 if(path==='..'||path.startsWith('../')||posix.isAbsolute(path))return [];
 const extension=posix.extname(path).toLowerCase();
 if(extension){
  // TS with bundler resolution accepts a .js specifier for a .ts source.
  return extension==='.js'
   ?[path,path.slice(0,-3)+'.ts',path.slice(0,-3)+'.tsx']
   :extension==='.mjs'?[path,path.slice(0,-4)+'.mts']:[path];
 }
 return [path+'.ts',path+'.tsx',path+'.mts',path+'.js',path+'.mjs',path+'.jsx',
  path+'.json',path+'.css',path+'/index.ts',path+'/index.tsx',path+'/index.js',
  path+'/index.mjs',path+'/index.json'];
}
export function missingRelativeImports(source,filename,virtualFiles){
 return relativeImports(source,filename).flatMap(specifier=>{
  const candidates=importCandidates(filename,specifier);
  return candidates.some(path=>virtualFiles.has(path))?[]:[{file:filename,specifier}];
 });
}
/** Candidates for baseline importers of a deleted or renamed path.
 * A /index.ts import is often written as './folder', not './index'. */
export function removedImportNeedles(paths){
 const terms=new Set();
 for(const path of paths){
  if(!SOURCE.test(path)&&!path.endsWith('.json'))continue;
  const name=posix.basename(path).replace(/\.(?:[cm]?[jt]sx?|css|json)$/i,'');
  const needle=name==='index'?posix.basename(posix.dirname(path)):name;
  if(needle)terms.add(needle);
 }
 return [...terms].sort();
}
/** Exact git exit 1 = no matching baseline files, other failures are BLOCKED. */
function baselineImporters(base,removed){
 const needles=removedImportNeedles(removed);
 if(!needles.length)return [];
 const args=['grep','-l','-F',...needles.flatMap(term=>['-e',term]),base,'--',...SOURCE_GLOBS];
 const result=spawnSync('git',args,{encoding:'utf8',maxBuffer:MAX_OUTPUT});
 if(result.status===1)return [];
 if(result.status!==0)throw Error('BASELINE_IMPORT_SEARCH_FAILED');
 const prefix=base+':';
 const paths=result.stdout.split(/\r?\n/).filter(Boolean);
 if(paths.some(path=>!path.startsWith(prefix)))throw Error('INVALID_GREP_OUTPUT');
 if(paths.length>2000)throw Error('BASELINE_IMPORT_SEARCH_LIMIT');
 return paths.map(path=>path.slice(prefix.length));
}

export function crossfrontImports(base){
 const preflight=workstreamPreflight(base);
 if(preflight.status!=='FILE_DISJOINT')return {status:'BLOCKED',preflight,missing:[]};
 const virtual=new Set(requiredGit('ls-tree','-r','--name-only',base).trim().split(/\r?\n/).filter(Boolean));
 const sources=[],removedPaths=new Set();
 for(const [front,head] of Object.entries(preflight.resolvedHeads)){
  // If F1/F2/F3 has synced commits from master, those inherited files are
  // already represented by the master's own snapshot. Inspect only the
  // changes authored by each front since its most recent master merge-base.
  const scanBase=front==='master'?base:preflight.pairwiseBases['master:'+front];
  if(!scanBase)throw Error('WORKSTREAM_MERGE_BASE_UNAVAILABLE_'+front);
  const diff=requiredGit('diff','--name-status','-M',scanBase,head.sha);
  for(const line of diff.split(/\r?\n/)){
   if(!line)continue;
   const [status,...names]=line.split('\t');
   if(!/^(?:A|C\d*|D|M|R\d*|T|U)$/.test(status))throw Error('INVALID_GIT_DIFF');
   // A rename deletes the old path. A copy keeps the original path.
   // Ignoring this distinction can falsely approve an import of a removed file.
   if(status.startsWith('R')){
    if(names.length!==2)throw Error('INVALID_GIT_RENAME');
    virtual.delete(names[0]);removedPaths.add(names[0]);
   }else if(status.startsWith('C')){
    if(names.length!==2)throw Error('INVALID_GIT_COPY');
   }else if(names.length!==1)throw Error('INVALID_GIT_DIFF_PATHS');
   const targets=status.startsWith('R')||status.startsWith('C')?[names[1]]:names;
   for(const file of targets){
    if(!file)throw Error('INVALID_GIT_DIFF_PATHS');
    if(git('cat-file','-e',head.sha+':'+file)===null){virtual.delete(file);removedPaths.add(file);continue;}
    virtual.add(file);
    if(SOURCE.test(file))sources.push({front,sha:head.sha,file});
   }
  }
 }
 // Also check untouched baseline consumers. They may import a path renamed
 // away in another branch and would not appear in any changed-file listing.
 const deleted=[...removedPaths].filter(path=>!virtual.has(path));
 const changed=new Set(sources.map(entry=>entry.file));
 const baselineSources=baselineImporters(base,deleted)
  .filter(path=>virtual.has(path)&&!changed.has(path));
 const missing=[];
 for(const entry of sources){
  const text=requiredGit('show',entry.sha+':'+entry.file);
  for(const unresolved of missingRelativeImports(text,entry.file,virtual))
   missing.push({...unresolved,front:entry.front});
 }
 for(const file of baselineSources){
  const text=requiredGit('show',base+':'+file);
  for(const unresolved of missingRelativeImports(text,file,virtual))
   missing.push({...unresolved,front:'baseline'});
 }
 return {status:missing.length?'MISSING_IMPORTS':'IMPORTS_RESOLVED',
  base,heads:preflight.resolvedHeads,sourceFilesChecked:sources.length,
  baselineImportersChecked:baselineSources.length,deletedPathsChecked:deleted.length,
  missing,semanticWarnings:preflight.warnings,
  note:'Changed files plus targeted unchanged baseline consumers of removed paths; literal TypeScript imports and CSS @import targets only. Does not certify dynamic paths, CSS cascade/selector conflicts, TypeScript, Next build, RLS or browsers.'};
}
function cli(){
 const argv=process.argv.slice(2);let base='',json=false;
 for(let i=0;i<argv.length;i++){
  if(argv[i]==='--base')base=argv[++i]??'';
  else if(argv[i]==='--json')json=true;
  else throw Error('INVALID_ARGUMENT');
 }
 const report=crossfrontImports(base);
 if(json)console.log(JSON.stringify(report,null,2));
 else{
  console.log('Orbit X crossfront imports: '+report.status);
  for(const item of report.missing)console.log('MISSING '+item.front+' '+item.file+' -> '+item.specifier);
  for(const item of report.semanticWarnings??[])console.log('REVIEW '+item.code);
 }
 process.exitCode=report.status==='IMPORTS_RESOLVED'?0:report.status==='MISSING_IMPORTS'?1:2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{cli();}catch(error){console.error('Orbit X crossfront imports: '+error.message);process.exitCode=2;}
}
