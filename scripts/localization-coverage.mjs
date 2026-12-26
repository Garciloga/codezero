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
/** Module-level `const es={…}; const en={…}` siblings: true only if every released language repeats the
 * Spanish keys with non-empty text and the same placeholders. */
export function completeLocaleConstants(constants,released){
 const base=constants.es&&shape(constants.es);if(!base?.size)return false;
 return released.filter(lang=>lang!=='es').every(lang=>{
  const other=constants[lang]&&shape(constants[lang]);
  return other?.size===base.size&&[...base].every(([key,text])=>typeof text!=='string'?other.has(key):typeof other.get(key)==='string'&&other.get(key).trim()&&placeholders(other.get(key))===placeholders(text));
 });
}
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
 return (/^lib\/detroid\/scenarios\/(?:editorial-chapters\/)?chapter-(?:0[2-9]|1\d|2[0-4])\.ts$/.test(file)||['lib/detroid/chapter-rubrics.ts','lib/detroid/scenarios/career-routes.ts'].includes(file))&&!reachable.has(file);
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

/** Read literal constants without evaluating repository code. Supports local
 * metadata spreads used by translation packs; calls/imported values fail closed. */
export function literalConstants(source){
 const tree=ts.createSourceFile('translations.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS),values=new Map();
 function read(node){
  node=unwrap(node);if(!node)return undefined;
  if(ts.isIdentifier(node))return values.get(node.text);
  if(ts.isArrayLiteralExpression(node)){
   const result=[];for(const item of node.elements){const spread=ts.isSpreadElement(item),v=read(spread?item.expression:item);if(v===undefined||spread&&!Array.isArray(v))return undefined;result.push(...(spread?v:[v]));}return result;
  }
  if(ts.isObjectLiteralExpression(node)){
   const result={};for(const prop of node.properties){
    if(ts.isSpreadAssignment(prop)){const v=read(prop.expression);if(!v||typeof v!=='object'||Array.isArray(v))return undefined;for(const [k,x]of Object.entries(v))Object.defineProperty(result,k,{value:x,enumerable:true,configurable:true});}
    else{if(!ts.isPropertyAssignment(prop))return undefined;const k=name(prop.name),v=read(prop.initializer);if(k===null||v===undefined)return undefined;Object.defineProperty(result,k,{value:v,enumerable:true,configurable:true});}
   }return result;
  }
  return literalObject(node);
 }
 function visit(node){if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)){const v=read(node.initializer);if(v!==undefined)values.set(node.name.text,v);}ts.forEachChild(node,visit);}
 visit(tree);return values;
}
/** Full keyed coverage, not an exemption for a translation directory. New,
 * missing, orphan, blank or mismatched entries remain blocking failures. Draft
 * coverage is recorded separately from linguistic approval/publication. */
export function chapterPackCoverage(chapterSource,packSource,chapterNumber){
 const suffix=String(chapterNumber).padStart(2,'0'),scenario=variableLiteral(chapterSource,'CHAPTER_'+suffix),constants=literalConstants(packSource);
 const sourceCovered=new Set(),packCovered=new Set(),issues=[];
 if(!scenario?.nodes||!scenario.id||!Number.isSafeInteger(scenario.version))return {sourceCovered,packCovered,issues:['NARRATIVE_SOURCE_UNREADABLE:'+suffix]};
 const expected={titles:Object.fromEntries(scenario.nodes.map(n=>[n.id,n.title])),choices:Object.fromEntries(scenario.nodes.flatMap(n=>(n.choices??[]).map(c=>[n.id+'.'+c.id,c.label])))};
 for(const lang of languages){
  const pack=constants.get('CHAPTER_'+suffix+'_'+lang.toUpperCase());
  if(!pack||pack.locale!==lang||pack.scenario!==scenario.id||pack.version!==scenario.version||pack.status!=='draft_needs_review'){issues.push('NARRATIVE_PACK_IDENTITY:'+suffix+':'+lang);continue;}
  for(const group of ['titles','choices']){
   const content=pack[group];
   if(!content||Array.isArray(content)||typeof content!=='object'){issues.push('NARRATIVE_PACK_GROUP:'+suffix+':'+lang+':'+group);continue;}
   for(const key of Object.keys(content))if(!Object.hasOwn(expected[group],key))issues.push('NARRATIVE_PACK_ORPHAN:'+suffix+':'+lang+':'+group+':'+key);
   for(const [key,original]of Object.entries(expected[group])){
    const translated=content[key];
    if(typeof translated!=='string'||!translated.trim()||placeholders(translated)!==placeholders(original))issues.push('NARRATIVE_PACK_TEXT:'+suffix+':'+lang+':'+group+':'+key);
    else packCovered.add(translated.replace(/\s+/g,' ').trim());
   }
  }
 }
 if(!issues.length)for(const group of Object.values(expected))for(const text of Object.values(group))sourceCovered.add(text.replace(/\s+/g,' ').trim());
 return {sourceCovered,packCovered,issues,approval:'pending_human_review'};
}
