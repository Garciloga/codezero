import test from 'node:test';
import assert from 'node:assert/strict';
import {relativeImports,importCandidates,missingRelativeImports,crossfrontImports,removedImportNeedles} from '../scripts/orbit-x-crossfront-imports.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('only literal relative imports from TSX AST are inspected',()=>{
 const source=[
  "import type {Journey} from '../../../lib/detroid/retrospective';",
  "import styles from './decision-tree.module.css';",
  "import {zoom} from './tree-zoom';",
  "export {thing} from './tree-copy';",
  "const local=await import('./minimap-viewport');",
  "const legacy=require('./old-module.js');",
  "import {useState} from 'react';",
  "const no=import(variable);",
  "// import nothing from './comment-only';"
 ].join('\n');
 assert.deepEqual(relativeImports(source,'app/components/detroid/experience/decision-tree.tsx'),[
  '../../../lib/detroid/retrospective','./decision-tree.module.css','./minimap-viewport',
  './old-module.js','./tree-copy','./tree-zoom'
 ]);
});
test('resolution covers TS, JSX, CSS, JSON, index and bundler JS-to-TS conventions',()=>{
 const file='app/components/detroid/experience/decision-tree.tsx';
 assert.ok(importCandidates(file,'./tree-zoom').includes('app/components/detroid/experience/tree-zoom.ts'));
 assert.deepEqual(importCandidates(file,'./decision-tree.module.css'),['app/components/detroid/experience/decision-tree.module.css']);
 assert.ok(importCandidates(file,'./old-module.js').includes('app/components/detroid/experience/old-module.ts'));
 assert.ok(importCandidates(file,'../../../../lib/detroid/retrospective').includes('lib/detroid/retrospective.ts'));
 assert.ok(importCandidates(file,'./components').includes('app/components/detroid/experience/components/index.tsx'));
 assert.deepEqual(importCandidates(file,'../../../../../outside'),[],'never inspect paths outside repository');
});
test('CSS @import dependencies are checked without parsing examples in comments or external URLs',()=>{
 const stylesheet=[
  '/* @import "./old.css"; */',
  '@import "./tokens.css";',
  '@import url(\'../mobile-viewport.css\');',
  '@import url("../shared/responsive.css") screen and (max-width:700px);',
  '@import "https://fonts.example.invalid/fonts.css";',
 ].join('\n');
 assert.deepEqual(relativeImports(stylesheet,'app/orbit-x-design-system.css'),[
  '../mobile-viewport.css','../shared/responsive.css','./tokens.css'
 ]);
 const files=new Set(['app/tokens.css','mobile-viewport.css']);
 assert.deepEqual(missingRelativeImports(stylesheet,'app/orbit-x-design-system.css',files),[
  {file:'app/orbit-x-design-system.css',specifier:'../shared/responsive.css'}
 ]);
});

test('missing relative imports are actionable and do not claim the repository was built',()=>{
 const file='app/components/detroid/experience/decision-tree.tsx';
 const source="import {a} from './tree-zoom';\nimport styles from './decision-tree.module.css';\nimport {b} from './missing';";
 const files=new Set([
  'app/components/detroid/experience/tree-zoom.ts',
  'app/components/detroid/experience/decision-tree.module.css'
 ]);
 assert.deepEqual(missingRelativeImports(source,file,files),[{file,specifier:'./missing'}]);
 files.add('app/components/detroid/experience/missing.ts');
 assert.deepEqual(missingRelativeImports(source,file,files),[]);
});


test('baseline dependency search covers index modules and excludes unrelated assets',()=>{
 assert.deepEqual(removedImportNeedles([
  'src/core/engine.ts','src/analytics/index.ts','app/styles/colors.css',
  'assets/logo.png','src/core/engine.ts','lib/content.json'
 ]),['analytics','colors','content','engine']);
});

test('unchanged baseline consumers of renamed files are scanned across four workstreams',()=>{
 const temp=mkdtempSync(join(tmpdir(),'orbit-import-gate-'));
 const cwd=process.cwd();
 const git=(...args)=>{
  const result=spawnSync('git',args,{cwd:temp,encoding:'utf8'});
  assert.equal(result.status,0,'git '+args.join(' ')+'\n'+result.stderr);
  return result.stdout.trim();
 };
 try{
  git('init','-b','main');
  git('config','user.email','orbit-qa@example.invalid');
  git('config','user.name','Orbit X QA');
  mkdirSync(join(temp,'src'));
  writeFileSync(join(temp,'src','original.ts'),'export const original=1;\n');
  writeFileSync(join(temp,'src','consumer.ts'),"import {original} from './original';\nexport const value=original;\n");
  git('add','.');git('commit','-m','shared base');
  const base=git('rev-parse','HEAD');
  const refs={
   master:'feat/orbit-x-integral-20261028',
   design:'feat/orbit-x-f1-design-system',
   prisma:'feat/orbit-x-f2-prisma-experience',
   mobile:'feat/orbit-x-f3-mobile-android'
  };
  for(const [front,name] of Object.entries(refs)){
   git('checkout','-b',name,base);
   // Master changes only a different source: the baseline consumer stays
   // untouched, so changed-file-only checks would incorrectly pass.
   if(front==='master')writeFileSync(join(temp,'src','master.ts'),
    "export const master=1;\n");
   if(front==='design')git('mv','src/original.ts','src/renamed.ts');
   if(front==='prisma')writeFileSync(join(temp,'src','prisma.ts'),'export const prisma=1;\n');
   if(front==='mobile')writeFileSync(join(temp,'src','mobile.ts'),'export const mobile=1;\n');
   git('add','-A');git('commit','-m',front);
   git('update-ref','refs/remotes/origin/'+name,git('rev-parse','HEAD'));
  }
  git('checkout','main');
  process.chdir(temp);
  const report=crossfrontImports(base);
  assert.equal(report.status,'MISSING_IMPORTS');
  assert.deepEqual(report.missing,[{
   file:'src/consumer.ts',specifier:'./original',front:'baseline'
  }]);
  assert.deepEqual(report.semanticWarnings,[]);
  // A missing file in an otherwise file-disjoint integration is still unsafe.
  assert.equal(report.sourceFilesChecked,4);
  assert.equal(report.deletedPathsChecked,1);
  assert.equal(report.baselineImportersChecked,1);
 }finally{process.chdir(cwd);rmSync(temp,{recursive:true,force:true});}
});

test('cross-front import scan avoids counting inherited master sources twice after design synced master',()=>{
 const dir=mkdtempSync(join(tmpdir(),'orbit-synced-imports-')),original=process.cwd();
 const git=(...args)=>{
  const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'});
  assert.equal(r.status,0,'git '+args.join(' ')+' '+r.stderr);return r.stdout.trim();
 };
 try{
  git('init','-b','main');git('config','user.email','qa@example.invalid');git('config','user.name','Orbit QA');
  mkdirSync(join(dir,'src'));
  writeFileSync(join(dir,'src','root.ts'),'export const root=1;\n');
  git('add','.');git('commit','-m','shared base');
  const base=git('rev-parse','HEAD');
  const refs={master:'feat/orbit-x-integral-20261028',design:'feat/orbit-x-f1-design-system',
   prisma:'feat/orbit-x-f2-prisma-experience',mobile:'feat/orbit-x-f3-mobile-android'};
  git('checkout','-b',refs.master,base);
  writeFileSync(join(dir,'src','inherited.ts'),'export const inherited=1;\n');
  git('add','.');git('commit','-m','master source inherited');
  git('checkout','-b',refs.design,git('rev-parse','HEAD'));
  writeFileSync(join(dir,'src','design.css'),':root{--orbit:1}\n');
  git('add','.');git('commit','-m','design own CSS');
  git('update-ref','refs/remotes/origin/'+refs.design,git('rev-parse','HEAD'));
  git('checkout',refs.master);
  writeFileSync(join(dir,'src','master-only.ts'),'export const later=1;\n');
  git('add','.');git('commit','-m','master continues');
  git('update-ref','refs/remotes/origin/'+refs.master,git('rev-parse','HEAD'));
  for(const front of ['prisma','mobile']){
   git('checkout','-b',refs[front],base);
   writeFileSync(join(dir,'src',front+'.ts'),'export const '+front+'=1;\n');
   git('add','.');git('commit','-m',front);
   git('update-ref','refs/remotes/origin/'+refs[front],git('rev-parse','HEAD'));
  }
  git('checkout','main');process.chdir(dir);
  const report=crossfrontImports(base);
  assert.equal(report.status,'IMPORTS_RESOLVED');
  assert.equal(report.sourceFilesChecked,5,'two master files, one design stylesheet, Prisma and mobile once each');
  assert.equal(report.baselineImportersChecked,0);
 }finally{process.chdir(original);rmSync(dir,{recursive:true,force:true});}
});
