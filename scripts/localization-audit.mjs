import {translationGate} from './localization-flag-policy.mjs';
import {RELEASED_LOCALES} from '../lib/localization/release-policy.ts';
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {unwrap,completeLocaleConstants,literalObject,inlineBundle,runtimeReachable,isUnreleasedNarrative,firstChapterCoverage,chapterPackCoverage} from './localization-coverage.mjs';
const attrs=new Set(['aria-label','aria-description','aria-valuetext','title','alt','placeholder','label']);
// Use repository-relative POSIX paths for exceptions and release gates on every OS.
export const normalizedAuditPath=file=>file.replaceAll('\\','/');
export const isLocalizationSource=file=>normalizedAuditPath(file).split('/').includes('localization');
export const normalized=s=>s.replace(/\s+/g,' ').trim();
// Only helpers declared exactly as (es,en,pt,fr)=>({es,en,pt,fr}) qualify; anything else stays on the ordinary scan.
function positionalLocaleHelpers(tree){
 const names=new Set(),order=['es','en','pt','fr'];
 const visit=node=>{
  if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.initializer&&ts.isArrowFunction(node.initializer)){
   const fn=node.initializer,params=fn.parameters.map(p=>ts.isIdentifier(p.name)?p.name.text:null);
   let body=fn.body;while(body&&ts.isParenthesizedExpression(body))body=body.expression;
   const props=body&&ts.isObjectLiteralExpression(body)?body.properties.map(p=>ts.isShorthandPropertyAssignment(p)?p.name.text:null):[];
   if(JSON.stringify(params)===JSON.stringify(order)&&JSON.stringify(props)===JSON.stringify(order))names.add(node.name.text);
  }
  ts.forEachChild(node,visit);
 };
 visit(tree);return names;
}
const bilingualHelper=/(?:^|\n)export const (\w+)\s*=\s*\(es: string, en: string\)(?:: \w+)?\s*=>\s*\(\{es, en\}\);/;
/** Local names of the (es,en)=>({es,en}) helper, imported from the module that declares exactly that. */
function bilingualHelpers(file,tree){
 const names=new Set();
 for(const st of tree.statements){
  if(!ts.isImportDeclaration(st)||!st.moduleSpecifier.text.startsWith('.')||!st.importClause?.namedBindings||!ts.isNamedImports(st.importClause.namedBindings))continue;
  const target=path.join(path.dirname(file),st.moduleSpecifier.text.replace(/\.ts$/,'')+'.ts');
  const helper=fs.existsSync(target)?fs.readFileSync(target,'utf8').match(bilingualHelper)?.[1]:null;
  for(const el of st.importClause.namedBindings.elements)if(helper&&(el.propertyName??el.name).text===helper)names.add(el.name.text);
 }
 const own=tree.text.match(bilingualHelper)?.[1];if(own)names.add(own);
 return names;
}
const literalText=n=>ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)?n.text:null;
const slots=s=>JSON.stringify([...new Set(s.match(/\{\w+\}/g)??[])].sort());
// A copy table row: 'texto en español': [en,pt,fr] or {en,pt,fr}. Every value must be a non-empty literal with the same placeholders.
function completeRow(p){
 if(!ts.isPropertyAssignment(p)||!(ts.isStringLiteral(p.name)||ts.isIdentifier(p.name)))return null;
 let values=null;
 if(ts.isArrayLiteralExpression(p.initializer)&&p.initializer.elements.length===3)values=p.initializer.elements.map(literalText);
 else if(ts.isObjectLiteralExpression(p.initializer)&&p.initializer.properties.length===3){
  const props=new Map(p.initializer.properties.filter(ts.isPropertyAssignment).map(x=>[x.name.text,literalText(x.initializer)]));
  values=['en','pt','fr'].map(lang=>props.get(lang)??null);
 }
 return values?.every(v=>v?.trim()&&slots(v)===slots(p.name.text))?p.name.text:null;
}
function tableDeclaration(node){
 const table=ts.isVariableDeclaration(node)?unwrap(node.initializer):null;
 return table&&ts.isObjectLiteralExpression(table)&&(node.type?/^(?:Readonly<)?Record<string,/.test(node.type.getText().replace(/\s+/g,'')):/COPY$/.test(node.name.getText()))?table:null;
}
/** The declaration a literal initializes, through `as const` and `satisfies`. */
const declarationOf=node=>{let p=node.parent;while(p&&(ts.isAsExpression(p)||ts.isSatisfiesExpression(p)||ts.isParenthesizedExpression(p)))p=p.parent;return p;};
// Rows typed as readonly [es,en,pt,fr] tuples, for texts matched by pattern.
const tupleTable=node=>ts.isVariableDeclaration(node)&&node.initializer&&ts.isArrayLiteralExpression(node.initializer)&&node.type?.getText().replace(/\s+/g,'')==='readonlyRow[]'
 &&/type Row=readonly \[es:string,en:string,pt:string,fr:string\]/.test(node.getSourceFile().text)?node.initializer:null;
function completeTuple(node){
 const values=ts.isArrayLiteralExpression(node)&&node.elements.length===4?node.elements.map(literalText):null;
 return values?.every(v=>v?.trim()&&slots(v)===slots(values[0]))?values[0]:null;
}
/** Top-level es/en/pt/fr constants of a module, when the released languages are complete. */
function localeConstants(tree){
 const nodes=new Map(),values={};
 for(const st of tree.statements)if(ts.isVariableStatement(st))for(const d of st.declarationList.declarations)
  if(ts.isIdentifier(d.name)&&['es','en','pt','fr'].includes(d.name.text)&&d.initializer){nodes.set(d.name.text,d);values[d.name.text]=literalObject(d.initializer);}
 return completeLocaleConstants(values,RELEASED_LOCALES)?new Set(nodes.values()):new Set();
}
/** Spanish texts of a module's own copy tables that carry the three translations. Incomplete rows are never included. */
export function translatedTableKeys(file,source){
 const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS),keys=new Set();
 for(const statement of tree.statements)if(ts.isVariableStatement(statement))for(const d of statement.declarationList.declarations){
  for(const p of tableDeclaration(d)?.properties??[]){const key=completeRow(p);if(key)keys.add(normalized(key));}
  for(const row of tupleTable(d)?.elements??[]){const key=completeTuple(row);if(key)keys.add(normalized(key));}
 }
 return keys;
}
// "Pausar"/"Reactivar" carry no accent or article: a screen shows them as the branch of a condition inside its markup.
function shownByState(node){
 let p=node.parent,child=node;
 while(p&&(ts.isParenthesizedExpression(p)||ts.isConditionalExpression(p)&&p.condition!==child)){
  if(ts.isConditionalExpression(p)&&/\b(?:locale|lang|language)\b|^l\b/.test(p.condition.getText()))return false; // inline per-language copy
  child=p;p=p.parent;}
 return child!==node&&Boolean(p)&&ts.isJsxExpression(p)&&!ts.isJsxAttribute(p.parent);
}
export function authoredStringAnalysis(file,source){
 const found=new Set(),inlineProblems=[],tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const bilingual=new Set(),pairs=bilingualHelpers(file,tree),positional=positionalLocaleHelpers(tree),localeSiblings=localeConstants(tree);
 function visit(node){
  // T('es','en','pt','fr') through a local (es,en,pt,fr)=>({es,en,pt,fr}) helper is an inline bundle.
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&positional.has(node.expression.text)){
   const args=node.arguments;
   const literal=args.length===4&&args.every(x=>ts.isStringLiteral(x)||ts.isNoSubstitutionTemplateLiteral(x));
   if(literal&&args.every(x=>normalized(x.text)))return;
   if(literal)inlineProblems.push('EMPTY_LOCALE_ARGUMENT:'+node.expression.text);
  }
  // t('es','en') carries its own English. The Spanish text is kept so the languages it lacks stay counted.
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&pairs.has(node.expression.text)&&node.arguments.length===2){
   const [es,en]=node.arguments.map(literalText);
   if(es?.trim()&&en?.trim()&&slots(es)===slots(en)){bilingual.add(normalized(es));return;}
  }
  if(localeSiblings.has(node))return;
  if(node.parent&&ts.isArrayLiteralExpression(node.parent)&&node.parent.parent&&tupleTable(node.parent.parent)===node.parent&&completeTuple(node))return;
  if(node.parent&&ts.isObjectLiteralExpression(node.parent)&&tableDeclaration(declarationOf(node.parent))===node.parent&&completeRow(node))return;
  const bundle=inlineBundle(node);
  if(bundle){
   if(!bundle.issues.length)return;
   inlineProblems.push(...bundle.issues);
  }
  if(ts.isJsxElement(node)&&(['code','textarea','script','style'].includes(node.openingElement.tagName.getText(tree))||node.openingElement.attributes.properties.some(a=>ts.isJsxAttribute(a)&&a.name.getText(tree)==='translate'&&a.initializer?.text==='no')))return;
  if(ts.isJsxText(node)){const text=normalized(node.text);if(/[\p{L}]/u.test(text))found.add(text);}
  if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)){
   const p=node.parent,v=normalized(node.text);
   if(ts.isLiteralTypeNode(p))return;
   if(ts.isJsxAttribute(p)&&attrs.has(p.name.getText(tree)))found.add(v);
   else if(!ts.isImportDeclaration(p)&&(/[À-ÿ¿¡]|\b(el|la|los|las|un|una|tu|tus|para|con|sin|del|de|por|No|Guardar|Enviar|Buscar|Cancelar|Volver|Continuar)\b/.test(v))&&!v.startsWith('/')&&!v.startsWith('http'))found.add(v);
   else if(shownByState(node)&&/^\p{Lu}\p{Ll}{2,}(?: [\p{L}\p{N}]+)*[.…:]?$/u.test(v))found.add(v);
  }
  if(ts.isTemplateExpression(node)){const v=normalized(node.head.text+node.templateSpans.map((x,i)=>`{${i}}`+x.literal.text).join(''));if(/[À-ÿ¿¡]|\b(de|tu|para|con|por|en|el|la)\b/.test(v))found.add(v);}
  ts.forEachChild(node,visit);
 }visit(tree);const paired=new Set([...bilingual].filter(s=>!found.has(s)));
 return {strings:[...found,...paired].filter(s=>s&&s!=='·'),paired,inlineProblems};
}
export const authoredStrings=(file,source)=>authoredStringAnalysis(file,source).strings;
// Short labels ("Avisar", "Compras") escape the heuristics above. Once a text has a reviewed translation,
// any file that spells it out needs it: whole literals, and "Prefijo: " followed by a value as "Prefijo: {0}".
export function catalogLiterals(source,known){
 const found=new Set(),add=text=>{const clean=normalized(text);if(known.has(clean))found.add(clean);if(/\s$/.test(text)&&known.has(clean+' {0}'))found.add(clean+' {0}');};
 // One pass per kind: "=> {… <" or an apostrophe in the copy must not swallow the literals that follow.
 for(const shape of [/"((?:[^"\\\n]|\\.)*)"/g,/'((?:[^'\\\n]|\\.)*)'/g,/`((?:[^`\\$]|\\.)*)(?:`|\$\{)/g,/>([^<>{}]+)(?=[<{])/g])for(const m of source.matchAll(shape))add(m[1]);
 return found;
}
export function audit(root='.'){
 const locales=['en','pt','fr'];const catalogs=Object.fromEntries(locales.map(lang=>[lang,Object.assign({},...['ui','home','server','curriculum','extension','social','mixed','suggestions','technical','client-extension','complete','screens','public-development'].map(kind=>JSON.parse(fs.readFileSync(path.join(root,`lib/localization/${lang}-${kind}.json`)))))]));
 const ignored=JSON.parse(fs.readFileSync(path.join(root,'scripts/localization-audit-exceptions.json')));
 const problems=[],files=[];let checked=0;
 function collect(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(isLocalizationSource(file))continue;if(entry.isDirectory())collect(file);else if(/\.(tsx|ts)$/.test(file))files.push(file);}}
 for(const dir of ['app','components','lib'])if(fs.existsSync(path.join(root,dir)))collect(path.join(root,dir));
 const relativeFiles=files.map(file=>normalizedAuditPath(path.relative(root,file))),reachable=runtimeReachable(root,relativeFiles);
 // A screen is covered by the tables it imports, directly or through another table module.
 const tables=new Map(),sources=new Map(files.map((file,i)=>[relativeFiles[i],fs.readFileSync(file,'utf8')]));
 for(const [file,source]of sources)if(file.endsWith('.ts')){const keys=translatedTableKeys(file,source);if(keys.size)tables.set(file,keys);}
 const importedTables=file=>[...sources.get(file).matchAll(/(?:from|import)\s*\(?['"](\.{1,2}\/[^'"]+)['"]/g)]
  .map(m=>path.posix.normalize(path.posix.join(path.posix.dirname(file),m[1])).replace(/\.(?:ts|js)$/,'')+'.ts').filter(x=>tables.has(x));
 function tableCoverage(file){const seen=new Set(),queue=tables.has(file)?[file]:importedTables(file),covered=new Set();
  while(queue.length){const next=queue.pop();if(seen.has(next))continue;seen.add(next);for(const key of tables.get(next))covered.add(key);queue.push(...importedTables(next));}
  return covered;}
 const campaign='lib/detroid/campaign.ts',presenter='lib/detroid/presentation-server.ts';
 const narrative=relativeFiles.includes(campaign)&&relativeFiles.includes(presenter)
  ?firstChapterCoverage(fs.readFileSync(path.join(root,campaign),'utf8'),fs.readFileSync(path.join(root,presenter),'utf8'))
  :{covered:new Set(),issues:[]};
 for(const source of narrative.issues)problems.push({file:campaign,locale:'structure',source});
 const keyedCoverage=new Map(),draftPacks=[];
 for(let chapter=2;chapter<=24;chapter++){
  const suffix=String(chapter).padStart(2,'0'),file='lib/detroid/scenarios/chapter-'+suffix+'.ts',packFile='lib/detroid/scenarios/translations/chapter-'+suffix+'.ts';
  if(!relativeFiles.includes(file)||!relativeFiles.includes(packFile))continue;
  const coverage=chapterPackCoverage(fs.readFileSync(path.join(root,file),'utf8'),fs.readFileSync(path.join(root,packFile),'utf8'),chapter);
  for(const source of coverage.issues)problems.push({file:packFile,locale:'structure',source});
  keyedCoverage.set(file,coverage.sourceCovered);keyedCoverage.set(packFile,coverage.packCovered);
  draftPacks.push({chapter,locales:['en','pt','fr'],complete:coverage.issues.length===0,approval:'pending_human_review'});
 }

 for(const item of JSON.parse(fs.readFileSync(path.join(root,'lib/learning-companions.json')))) for(const field of ['title','steps','failure','challenge']) { checked++; for(const lang of locales) if(!catalogs[lang][item[field]]) problems.push({file:'lib/learning-companions.json',locale:lang,source:item[field]}); }
 // Snapshots of published authored content are audited too; live DB edits must refresh these.
 for (const file of ['localization-curriculum-source.json','localization-faq-source.json']) {
  const content=JSON.parse(fs.readFileSync(path.join(root,file)));
  const visit=value=>{if(Array.isArray(value)){for(const item of value)visit(item);}else if(value&&typeof value==='object'){for(const [field,item]of Object.entries(value)){if(['title','description','content','instructions','prompt','question','answer','option_a','option_b','option_c','option_d'].includes(field)&&typeof item==='string'){checked++;for(const lang of locales)if(!catalogs[lang][item]&&!catalogs[lang][normalized(item)])problems.push({file,locale:lang,source:item});}else if(item&&typeof item==='object')visit(item);}}};visit(content);
 }
 for(const file of files){
  const relative=normalizedAuditPath(path.relative(root,file)),analysis=authoredStringAnalysis(file,sources.get(relative)),tabled=tableCoverage(relative);
  for(const source of analysis.inlineProblems)problems.push({file:relative,locale:'structure',source});
  for(const s of analysis.strings){
   checked++;
   if(ignored[relative]?.includes(s)||(relative===campaign&&narrative.covered.has(s))||keyedCoverage.get(relative)?.has(s)||tabled.has(s))continue;
   for(const lang of locales)if(lang==='en'&&analysis.paired.has(s))continue;else if(!Object.hasOwn(catalogs[lang],s)||!catalogs[lang][s]?.trim())problems.push({file:relative,locale:lang,source:s});
  }
 }
 const unreleased=problems.filter(p=>isUnreleasedNarrative(p.file,reachable));
 const active=problems.filter(p=>!isUnreleasedNarrative(p.file,reachable));
 // Owner decision, 2026-12-24: only the languages in the production selector block a release. The others stay
 // counted here and become blocking the moment RELEASED_LOCALES includes them. Malformed copies always block.
 const hidden=p=>locales.some(lang=>!RELEASED_LOCALES.includes(lang)&&(p.locale===lang||p.locale==='structure'&&p.source==='MISSING_LOCALE:'+lang));
 const pendingLocales=active.filter(hidden),released=active.filter(p=>!hidden(p));
 const warnings=released.filter(p=>translationGate(p.file)==='warning');
 return {checked,problems:released.filter(p=>translationGate(p.file)==='error'),warnings,unreleased,pendingLocales,draftPacks};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const result=audit();if(result.warnings.length)console.warn(`Inactive modules: ${result.warnings.length} pending translations`);for(const x of result.problems)console.error(`${x.locale} ${x.file}: ${x.source.slice(0,120)}`);
 if(result.unreleased.length)console.warn(`Unreleased narratives (not reachable from app runtime): ${result.unreleased.length} pending translations; not certified.`);
 if(result.pendingLocales.length)console.warn(`Languages not in the selector: ${result.pendingLocales.length} pending translations; not certified.`);
 console.log(`Translation audit: ${result.checked} authored occurrences; ${result.problems.length} missing translations.`);if(result.problems.length)process.exitCode=1;
}

