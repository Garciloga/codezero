import {translationGate} from './localization-flag-policy.mjs';
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {keyedDictionaries,dictionaryLookups} from './localization-dictionaries.mjs';
import {inlineBundle,runtimeReachable,isUnreleasedNarrative,firstChapterCoverage,chapterPackCoverage} from './localization-coverage.mjs';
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
export function authoredStringAnalysis(file,source,translated=()=>false){
 const found=new Set(),inlineProblems=[],tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const positional=positionalLocaleHelpers(tree);
 const dictionaries=keyedDictionaries(tree);inlineProblems.push(...dictionaries.issues);
 function visit(node){
  if(dictionaries.covered.has(node))return;
  // T('es','en','pt','fr') through a local (es,en,pt,fr)=>({es,en,pt,fr}) helper is an inline bundle.
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&positional.has(node.expression.text)){
   const args=node.arguments;
   const literal=args.length===4&&args.every(x=>ts.isStringLiteral(x)||ts.isNoSubstitutionTemplateLiteral(x));
   if(literal&&args.every(x=>normalized(x.text)))return;
   if(literal)inlineProblems.push('EMPTY_LOCALE_ARGUMENT:'+node.expression.text);
  }
  const bundle=inlineBundle(node);
  if(bundle){
   if(!bundle.issues.length)return;
   inlineProblems.push(...bundle.issues);
  }
  if(ts.isJsxElement(node)&&(['code','textarea','script','style'].includes(node.openingElement.tagName.getText(tree))||node.openingElement.attributes.properties.some(a=>ts.isJsxAttribute(a)&&a.name.getText(tree)==='translate'&&a.initializer?.text==='no')))return;
  if(ts.isJsxText(node)){const text=normalized(node.text);if(/[\p{L}]/u.test(text))found.add(text);}
  if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)){
   if(translated(node))return;
   const p=node.parent,v=normalized(node.text);
   if(ts.isLiteralTypeNode(p))return;
   if(ts.isJsxAttribute(p)&&attrs.has(p.name.getText(tree)))found.add(v);
   else if(!ts.isImportDeclaration(p)&&(/[À-ÿ¿¡]|\b(el|la|los|las|un|una|tu|tus|para|con|sin|del|de|por|No|Guardar|Enviar|Buscar|Cancelar|Volver|Continuar)\b/.test(v))&&!v.startsWith('/')&&!v.startsWith('http'))found.add(v);
  }
  if(ts.isTemplateExpression(node)){const v=normalized(node.head.text+node.templateSpans.map((x,i)=>`{${i}}`+x.literal.text).join(''));if(/[À-ÿ¿¡]|\b(de|tu|para|con|por|en|el|la)\b/.test(v))found.add(v);}
  ts.forEachChild(node,visit);
 }visit(tree);return {strings:[...found].filter(s=>s&&s!=='·'),inlineProblems};
}
export const authoredStrings=(file,source)=>authoredStringAnalysis(file,source).strings;
export function audit(root='.'){
 const locales=['en','pt','fr'];const catalogs=Object.fromEntries(locales.map(lang=>[lang,Object.assign({},...['ui','home','server','curriculum','extension','social','mixed','suggestions','technical','client-extension','complete','public-development'].map(kind=>JSON.parse(fs.readFileSync(path.join(root,`lib/localization/${lang}-${kind}.json`)))))]));
 const ignored=JSON.parse(fs.readFileSync(path.join(root,'scripts/localization-audit-exceptions.json')));
 const problems=[],files=[];let checked=0;
 function collect(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(isLocalizationSource(file))continue;if(entry.isDirectory())collect(file);else if(/\.(tsx|ts)$/.test(file))files.push(file);}}
 collect(path.join(root,'app'));collect(path.join(root,'lib'));
 const relativeFiles=files.map(file=>normalizedAuditPath(path.relative(root,file))),reachable=runtimeReachable(root,relativeFiles);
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
 const lookup=dictionaryLookups(relativeFiles,file=>fs.readFileSync(path.join(root,file),'utf8'));
 for(const file of files){
  const relative=normalizedAuditPath(path.relative(root,file)),analysis=authoredStringAnalysis(file,fs.readFileSync(file,'utf8'),lookup(normalizedAuditPath(path.relative(root,file))));
  for(const source of analysis.inlineProblems)problems.push({file:relative,locale:'structure',source});
  for(const s of analysis.strings){
   checked++;
   if(ignored[relative]?.includes(s)||(relative===campaign&&narrative.covered.has(s))||keyedCoverage.get(relative)?.has(s))continue;
   for(const lang of locales)if(!Object.hasOwn(catalogs[lang],s)||!catalogs[lang][s]?.trim())problems.push({file:relative,locale:lang,source:s});
  }
 }
 const unreleased=problems.filter(p=>isUnreleasedNarrative(p.file,reachable));
 const active=problems.filter(p=>!isUnreleasedNarrative(p.file,reachable));
 const warnings=active.filter(p=>translationGate(p.file)==='warning');
 return {checked,problems:active.filter(p=>translationGate(p.file)==='error'),warnings,unreleased,draftPacks};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const result=audit();if(result.warnings.length)console.warn(`Inactive modules: ${result.warnings.length} pending translations`);for(const x of result.problems)console.error(`${x.locale} ${x.file}: ${x.source.slice(0,120)}`);
 if(result.unreleased.length)console.warn(`Unreleased narratives (not reachable from app runtime): ${result.unreleased.length} pending translations; not certified.`);
 console.log(`Translation audit: ${result.checked} authored occurrences; ${result.problems.length} missing translations.`);if(result.problems.length)process.exitCode=1;
}

