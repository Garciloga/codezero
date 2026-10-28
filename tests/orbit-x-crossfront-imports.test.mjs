import test from 'node:test';
import assert from 'node:assert/strict';
import {relativeImports,importCandidates,missingRelativeImports} from '../scripts/orbit-x-crossfront-imports.mjs';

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
 assert.ok(importCandidates(file,'../../../lib/detroid/retrospective').includes('lib/detroid/retrospective.ts'));
 assert.ok(importCandidates(file,'./components').includes('app/components/detroid/experience/components/index.tsx'));
 assert.deepEqual(importCandidates(file,'../../../../../outside'),[],'never inspect paths outside repository');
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
