import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const languages=['en','pt','fr'];
export const unwrap=node=>{
 while(node&&(ts.isAsExpression(node)||ts.isSatisfiesExpression(node)||ts.isParenthesizedExpression(node)))node=node.expression;
 return node;
};
const name=node=>node&&(ts.isIdentifier(node)||ts.isStringLiteral(node)||ts.isNumericLiteral(node))?node.text:null;
export function literalObject(node){
 node=unwrap(node);
 if(!node)return undefined;
 if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))return node.text;
 if(ts.isNumericLiteral(node))return Number(node.text);
 if(node.kind===ts.SyntaxKind.TrueKeyword)return true;
 if(node.kind===ts.SyntaxKind.FalseKeyword)return false;
 if(node.kind===ts.SyntaxKind.NullKeyword)return null;
 if(ts.isPrefixUnaryExpression(node)&&node.operator===ts.SyntaxKind.MinusToken){const n=literalObject(node.operand);return typeof n==='number'?-n:undefined;}
 if(ts.isArrayLiteralExpression(node)){
  const values=node.elements.map(literalObject);return values.some(v=>v===undefined)?undefined:values;
 }
 if(ts.isObjectLiteralExpression(node)){
  const value={};
  for(const prop of node.properties){
   if(!ts.isPropertyAssignment(prop))return undefined;
   const key=name(prop.name),v=literalObject(prop.initializer);
   if(key===null||v===undefined||Object.hasOwn(value,key))return undefined;
   Object.defineProperty(value,key,{value:v,enumerable:true});
  }
  return value;
 }
 return undefined;
}
export function variableLiteral(source,variable){
 const tree=ts.createSourceFile('source.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let value;
 function visit(node){if(ts.isVariableDeclaration(node)&&name(node.name)===variable)value=literalObject(node.initializer);ts.forEachChild(node,visit);}
 visit(tree);return value;
}
function shape(value,prefix='',result=new Map()){
 if(typeof value==='string')result.set(prefix,value);
 else if(Array.isArray(value))value.forEach((v,i)=>shape(v,prefix+'/'+i,result));
 else if(value&&typeof value==='object')for(const [k,v]of Object.entries(value))shape(v,prefix+'/'+k,result);
 else result.set(prefix,typeof value+':'+String(value));
 return result;
}
const placeholders=text=>JSON.stringify((text.match(/\{[\w]+\}/g)??[]).sort());
/** Only complete, literal locale siblings are covered. Missing keys, empty text,
 * opaque expressions and placeholder changes remain errors, never exemptions. */
export function inlineBundle(node){
 if(!ts.isObjectLiteralExpression(node))return null;
 const keys=node.properties.map(p=>ts.isPropertyAssignment(p)?name(p.name):null);
 const localeKeys=keys.filter(k=>['es',...languages].includes(k));
 if(localeKeys.length<2||localeKeys.length!==keys.length)return null;
 const value=literalObject(node),issues=[];
 // Referenced or computed values remain on the ordinary scan path. Do not
 // exempt them or mistake a runtime locale map for an incomplete literal copy.
 if(!value)return null;
 for(const lang of languages)if(!Object.hasOwn(value,lang))issues.push('MISSING_LOCALE:'+lang);
 const base=shape(value.es??value.en),baseKeys=[...base.keys()].sort();
 if(!base.size)issues.push('EMPTY_LOCALE_BUNDLE');
 for(const lang of Object.keys(value)){
  const translated=shape(value[lang]);
  if(JSON.stringify([...translated.keys()].sort())!==JSON.stringify(baseKeys))issues.push('LOCALE_KEYS:'+lang);
  for(const [key,text]of translated){
   if(typeof text==='string'&&!text.trim())issues.push('EMPTY_TEXT:'+lang+key);
   if(base.has(key)&&placeholders(base.get(key))!==placeholders(text))issues.push('PLACEHOLDERS:'+lang+key);
  }
 }
 return {issues,locales:Object.keys(value),leaves:base.size};
}
/** Conservative runtime import graph. App files are roots; both reexports and
 * literal dynamic imports count. Type-only imports do not expose narratives. */
export function runtimeReachable(root,files){
 const all=new Set(files.map(f=>path.resolve(root,f))),edges=new Map();
 function resolve(file,specifier){
  const base=specifier.startsWith('.')?path.resolve(path.dirname(file),specifier):specifier.startsWith('@/')?path.resolve(root,specifier.slice(2)):null;
  if(!base)return null;
  return ['', '.ts','.tsx','/index.ts','/index.tsx'].map(s=>base+s).find(p=>all.has(p))??null;
 }
 for(const file of all){
  const tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,false,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS),deps=[];
  function visit(node){
   if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node)){
    const spec=node.moduleSpecifier;
    const typeOnly=node.isTypeOnly||node.importClause?.isTypeOnly;
    if(!typeOnly&&spec&&ts.isStringLiteral(spec)){const dep=resolve(file,spec.text);if(dep)deps.push(dep);}
   }
   if(ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(node.expression)&&node.expression.text==='require'))){
    const arg=node.arguments[0];
    if(arg&&ts.isStringLiteral(arg)){const dep=resolve(file,arg.text);if(dep)deps.push(dep);}
    else if(arg&&ts.isTemplateExpression(arg)&&arg.head.text.startsWith('.')){
     const prefix=path.resolve(path.dirname(file),arg.head.text),suffix=arg.templateSpans.at(-1).literal.text;
     deps.push(...[...all].filter(candidate=>candidate.startsWith(prefix)&&candidate.endsWith(suffix)));
    }else{
     // A computed import with no statically bounded path can load a draft.
     // Fail closed: no source is declared unreachable on that evidence.
     deps.push(...all);
    }
   }
   ts.forEachChild(node,visit);
  }
  visit(tree);edges.set(file,deps);
 }
 const reached=new Set(),pending=[...all].filter(f=>path.relative(root,f).replaceAll('\\','/').startsWith('app/'));
 while(pending.length){const file=pending.pop();if(reached.has(file))continue;reached.add(file);pending.push(...(edges.get(file)??[]));}
 return new Set([...reached].map(f=>path.relative(root,f).replaceAll('\\','/')));
}
export function isUnreleasedNarrative(file,reachable){
 return /^lib\/detroid\/scenarios\/(?:editorial-chapters\/)?chapter-(?:0[2-9]|1\d|2[0-4])\.ts$/.test(file)&&!reachable.has(file);
}
/** Verify the server-only first chapter presenter against actual node/choice IDs.
 * No scenario text is copied into a client catalog or evaluated as code. */
export function firstChapterCoverage(campaignSource,presenterSource){
 const chapter=variableLiteral(campaignSource,'FIRST_CHAPTER'),translations=variableLiteral(presenterSource,'translations');
 const covered=new Set(),issues=[];
 if(!chapter?.nodes||!translations)return {covered,issues:['NARRATIVE_SOURCE_UNREADABLE']};
 for(const node of chapter.nodes){
  const rows=[[node.title,lang=>translations[lang]?.titles?.[node.id]],...(node.choices??[]).map(c=>[c.label,lang=>translations[lang]?.choices?.[node.id+'.'+c.id]])];
  for(const [text,read]of rows){
   let complete=true;
   for(const lang of languages){const value=read(lang);if(typeof value!=='string'||!value.trim()||placeholders(value)!==placeholders(text)){issues.push('NARRATIVE_TRANSLATION:'+lang+':'+node.id);complete=false;}}
   if(complete)covered.add(text.replace(/\s+/g,' ').trim());
  }
 }
 return {covered,issues};
}
