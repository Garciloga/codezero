import ts from 'typescript';
import path from 'node:path';
// Copy dictionaries whose key (or first column) is the Spanish text and whose value holds the three translations:
//   Record<string,{en:string;pt:string;fr:string}>          {'Hola':{en:'Hi',pt:'Olá',fr:'Salut'}}
//   Record<string,readonly [en,pt,fr]>                      {'Hola':['Hi','Olá','Salut']}
//   readonly Row[] with Row=readonly [es,en,pt,fr]          [['Hola','Hi','Olá','Salut']]
// The declared type decides, never the shape alone: three Spanish keywords in an array are not a translation.
// Every entry is still checked: empty text and changed {x} placeholders are reported, never exempted.
const LANGS=['en','pt','fr'];
const text=node=>node&&(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))?node.text:null;
const normal=value=>value.replace(/\s+/g,' ').trim();
const compact=value=>value.replace(/\s+/g,'');
const placeholders=value=>JSON.stringify((value.match(/\{\w+\}/g)??[]).sort());
const unwrap=node=>{
 while(node&&(ts.isAsExpression(node)||ts.isSatisfiesExpression(node)||ts.isParenthesizedExpression(node)
  ||(ts.isCallExpression(node)&&node.arguments.length===1&&node.expression.getText()==='Object.freeze')))
  node=ts.isCallExpression(node)?node.arguments[0]:node.expression;
 return node;
};
const declaredType=declaration=>{
 let type=declaration.type?.getText()??'',node=declaration.initializer;
 while(!type&&node){
  if(ts.isSatisfiesExpression(node))type=node.type.getText();
  node=ts.isAsExpression(node)||ts.isSatisfiesExpression(node)||ts.isParenthesizedExpression(node)?node.expression
   :ts.isCallExpression(node)&&node.expression.getText()==='Object.freeze'?node.arguments[0]:null;
 }
 return compact(type).replaceAll('Readonly<','').replaceAll(';}','}').replaceAll(';',',');
};
/** Row is [en,pt,fr] unless the file declares it with a leading Spanish column. */
function rowColumns(tree){
 for(const node of tree.statements)if(ts.isTypeAliasDeclaration(node)&&node.name.text==='Row'){
  const type=compact(node.type.getText());
  if(type==='readonly[es:string,en:string,pt:string,fr:string]')return 4;
  return type==='readonly[en:string,pt:string,fr:string]'?3:0;
 }
 for(const node of tree.statements)if(ts.isImportDeclaration(node)&&/\/clock-panel(\.ts)?$/.test(text(node.moduleSpecifier)??'')
  &&/\bRow\b/.test(node.importClause?.getText()??''))return 3;
 return 0;
}
export function keyedDictionaries(tree){
 const covered=new Set(),keys=new Set(),forms=new Map(),issues=[],columns=rowColumns(tree);
 const check=(source,values)=>{
  values.forEach((value,i)=>{
   if(!value?.trim())issues.push(`EMPTY_TEXT:${LANGS[i]}/${source}`);
   else if(placeholders(value)!==placeholders(source))issues.push(`PLACEHOLDERS:${LANGS[i]}/${source}`);
  });
 };
 const entry=(prop,form)=>{
  if(!ts.isPropertyAssignment(prop))return;
  const source=text(prop.name)??(ts.isIdentifier(prop.name)?prop.name.text:null),value=unwrap(prop.initializer);
  if(source===null)return;
  let values=null;
  if(form==='object'&&ts.isObjectLiteralExpression(value)&&value.properties.length===3&&value.properties.every(p=>ts.isPropertyAssignment(p))){
   const map=new Map(value.properties.map(p=>[text(p.name)??p.name.getText(),text(p.initializer)]));
   if(LANGS.every(lang=>map.has(lang)))values=LANGS.map(lang=>map.get(lang));
  }
  if(form==='tuple'&&ts.isArrayLiteralExpression(value)&&value.elements.length===3)values=value.elements.map(text);
  // Computed or partial entries stay on the ordinary scan.
  if(!values||values.some(v=>v===null))return;
  check(source,values);covered.add(prop);keys.add(normal(source));
 };
 const visit=node=>{
  if(ts.isVariableDeclaration(node)&&node.initializer){
   const type=declaredType(node),value=unwrap(node.initializer);
   const object=/^Record<string,\{en:string,pt:string,fr:string\}>+$/.test(type);
   const tuple=/^Record<string,readonly\[string,string,string\]>+$/.test(type)||(columns===3&&/^Record<string,Row>+$/.test(type));
   if(object||tuple)forms.set(node.name.getText(),object?'object':'tuple');
   if((object||tuple)&&ts.isObjectLiteralExpression(value))for(const prop of value.properties)entry(prop,object?'object':'tuple');
   if(columns===4&&type==='readonlyRow[]'&&ts.isArrayLiteralExpression(value))for(const row of value.elements){
    const cells=ts.isArrayLiteralExpression(row)&&row.elements.length===4?row.elements.map(text):null;
    if(!cells||cells.some(v=>v===null))continue;
    check(cells[0],cells.slice(1));covered.add(row);keys.add(normal(cells[0]));
   }
  }
  // Object.assign(translations,{…}) extends a dictionary declared above.
  if(ts.isCallExpression(node)&&node.expression.getText()==='Object.assign'&&forms.has(node.arguments[0]?.getText()))
   for(const extra of node.arguments.slice(1)){const value=unwrap(extra);if(ts.isObjectLiteralExpression(value))for(const prop of value.properties)entry(prop,forms.get(node.arguments[0].getText()));}
  ts.forEachChild(node,visit);
 };
 visit(tree);return {covered,keys,issues};
}
const parse=(file,source)=>ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
function runtimeImports(file,tree,has){
 const found=[];
 for(const node of tree.statements){
  if(!ts.isImportDeclaration(node)||node.importClause?.isTypeOnly)continue;
  const spec=text(node.moduleSpecifier);if(!spec?.startsWith('.'))continue;
  const base=path.posix.join(path.posix.dirname(file),spec),target=[base,base+'.ts',base+'.tsx',base+'/index.ts'].find(has);
  const bindings=node.importClause?.namedBindings;
  if(target)found.push({target,names:bindings&&ts.isNamedImports(bindings)?bindings.elements.filter(x=>!x.isTypeOnly).map(x=>x.name.text):[]});
 }
 return found;
}
/** Finds texts a screen asks a dictionary for: const t=attendanceText(locale); t('Hola').
 * Only the call argument is covered, and only when that dictionary (or one it falls back to) has the key. */
export function dictionaryLookups(files,read){
 const all=new Set(files),trees=new Map(),own=new Map(),full=new Map();
 const tree=file=>{if(!trees.has(file))trees.set(file,parse(file,read(file)));return trees.get(file);};
 const ownKeys=file=>{if(!own.has(file))own.set(file,/\.tsx$/.test(file)?new Set():keyedDictionaries(tree(file)).keys);return own.get(file);};
 const keysOf=(file,seen=new Set())=>{
  if(full.has(file))return full.get(file);
  if(seen.has(file)||!file.startsWith('lib/'))return new Set();
  seen.add(file);const keys=new Set(ownKeys(file));
  for(const {target}of runtimeImports(file,tree(file),f=>all.has(f)))for(const key of keysOf(target,seen))keys.add(key);
  if(seen.values().next().value===file)full.set(file,keys);
  return keys;
 };
 return file=>{
  const root=tree(file),sources=new Map(),translators=new Map();
  // Only modules that hold a dictionary, or wrap one directly, provide a translator.
  for(const {target,names}of runtimeImports(file,root,f=>all.has(f))){
   if(!target.startsWith('lib/'))continue;
   const near=ownKeys(target).size||runtimeImports(target,tree(target),f=>all.has(f)).some(x=>x.target.startsWith('lib/')&&ownKeys(x.target).size);
   if(near)for(const name of names)if(/(?:Text|Language|^st)$/.test(name))sources.set(name,target);
  }
  if(!sources.size)return ()=>false;
  const visit=node=>{
   if(ts.isVariableDeclaration(node)&&node.initializer){
    let value=node.initializer;
    if(ts.isArrowFunction(value))value=value.body;
    if(ts.isCallExpression(value)&&ts.isIdentifier(value.expression)&&sources.has(value.expression.text)){
     const target=sources.get(value.expression.text);
     const names=ts.isIdentifier(node.name)?[node.name.text]:ts.isObjectBindingPattern(node.name)?node.name.elements.map(x=>x.name.getText()).filter(x=>x==='t'):[];
     for(const name of names)translators.set(name,target);
    }
   }
   ts.forEachChild(node,visit);
  };
  visit(root);
  return node=>{
   let top=node;
   while(ts.isConditionalExpression(top.parent)&&top.parent.condition!==top||ts.isParenthesizedExpression(top.parent))top=top.parent;
   const call=top.parent;
   if(!ts.isCallExpression(call)||!ts.isIdentifier(call.expression))return false;
   const name=call.expression.text,direct=sources.get(name),target=direct??translators.get(name);
   if(!target||call.arguments[direct?1:0]!==top)return false;
   return keysOf(target).has(normal(node.text));
  };
 };
}
