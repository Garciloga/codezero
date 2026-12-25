import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
// URLs, environment keys and identifiers remain stable. Only user-facing literals are inspected.
const issues=[];
const technical={'lib/localization/shared.ts':['CodeZero','Empezó con el nombre CodeZero,','Inicialmente comenzó como CodeZero,'],'lib/user-appearance.ts':['codezero.appearance.v1:']};
// Repository slug, environment keys, database schema and lab context tag: identifiers, not the product name.
const withoutIdentifiers=value=>value.replace(/Garciloga\/codezero\b|\bCODEZERO_[A-Z0-9_]+|\bcodezero_private\b|\[ctx:codezero\]/g,'');
// Offline lab prompts about this repository; nobody sees them as product copy.
const labPrompts=new Set(['Verify schema migration compatibility for codezero relational database stack','Analyze la arquitectura de codezero and verify memory isolation entre organizaciones','Audita la integracion tecnica entre el frontend React 19 y las tablas SQL en codezero']);
function allowed(value){if(!/CodeZero/i.test(withoutIdentifiers(value))||labPrompts.has(value))return true;return /^attachment; filename="codezero-/.test(value)|| /^https?:\/\/|^\/|^[A-Z0-9_]+$|^[a-z0-9_-]+$/.test(value)||value.startsWith('Empezó con el nombre CodeZero,')||value.startsWith('Inicialmente comenzó como CodeZero,');}
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name).replaceAll('\\','/');if(e.isDirectory())walk(f);else if(/\.(ts|tsx|json|html)$/.test(f)){
 const source=fs.readFileSync(f,'utf8');
 if(f.includes('/localization/')&&f.endsWith('.json')){for(const [k,v]of Object.entries(JSON.parse(source)))if(typeof v==='string'&&/CodeZero/i.test(v)&&!allowed(v)&&!allowed(k))issues.push(`${f}: ${k}`);}
 else if(f.endsWith('.html')){const visible=source.replace(/<[^>]*>/g,'');if(/CodeZero/i.test(visible))issues.push(f);}
 else {const tree=ts.createSourceFile(f,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);function visit(n){if((ts.isJsxText(n)||ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))&&/CodeZero/i.test(n.text)&&!allowed(n.text)&&!technical[f]?.includes(n.text)&&!ts.isImportDeclaration(n.parent)){issues.push(`${f}:${tree.getLineAndCharacterOfPosition(n.pos).line+1}`);}ts.forEachChild(n,visit);}visit(tree);}
 }}}
walk('app');walk('lib');walk('supabase/templates');
console.log(`Brand audit: ${issues.length} findings`);for(const i of issues)console.error(i);if(issues.length)process.exitCode=1;
