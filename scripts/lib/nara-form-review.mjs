// Read-only syntax inspection, not execution or an authorization audit.
import ts from 'typescript';
import {posix} from 'node:path';
import {verifyCodeEvidence} from './nara-author-review.mjs';
import {hash} from './nara-neural-dataset.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
const all=(root,predicate)=>{const found=[];const visit=n=>{if(predicate(n))found.push(n);ts.forEachChild(n,visit);};visit(root);return found;};
const compact=s=>s.replace(/\s+/g,'');
const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
const safeAttributes=node=>{
 const attrs=node.attributes.properties;
 return !attrs.some(ts.isJsxSpreadAttribute)&&new Set(attrs.map(a=>a.name.getText())).size===attrs.length;
};
const attribute=(node,name)=>node.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText()===name);
const binding=(node,name)=>{const a=attribute(node,name);return a?.initializer&&ts.isJsxExpression(a.initializer)?a.initializer.expression?.getText():null;};
const opening=n=>ts.isJsxElement(n)?n.openingElement:n;
const element=(n,name)=>(ts.isJsxElement(n)||ts.isJsxSelfClosingElement(n))&&opening(n).tagName.getText()===name;
const single=(items,reason)=>{if(items.length!==1)throw Error('FORM_REVIEW_'+reason);return items[0];};
const parse=(name,text)=>{const f=ts.createSourceFile(name,text,ts.ScriptTarget.Latest,true,name.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);if(f.parseDiagnostics.length)throw Error('FORM_REVIEW_PARSE_FAILED');return f;};
function imported(file,identifier,modulePath){
 return all(file,n=>ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)&&n.moduleSpecifier.text===modulePath&&
  n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)&&n.importClause.namedBindings.elements.some(e=>e.name.text===identifier&&(!e.propertyName||e.propertyName.text===identifier))).length===1;
}
export function inspectFormSyntax(rule,texts){
 const page=parse(rule.codeEvidence.page.path,texts.page),component=parse(rule.codeEvidence.component.path,texts.component),api=parse(rule.codeEvidence.api.path,texts.api);
 if(!imported(page,rule.component,rule.componentImport)||posix.normalize(posix.join(posix.dirname(rule.codeEvidence.page.path),rule.componentImport)+'.tsx')!==rule.codeEvidence.component.path)throw Error('FORM_REVIEW_COMPONENT_IMPORT');
 if(!imported(component,'postJson','./api')||posix.join(posix.dirname(rule.codeEvidence.component.path),'api.ts')!==rule.codeEvidence.api.path)throw Error('FORM_REVIEW_API_IMPORT');
 const render=single(all(page,n=>element(n,rule.component)),'RENDER_COUNT');
 const guards=all(page,n=>ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&
  compact(n.left.getText())===compact(rule.permission)&&all(n.right,x=>x===render).length===1);
 single(guards,'PERMISSION_GUARD');
 const fn=single(all(component,n=>ts.isFunctionDeclaration(n)&&n.name?.text===rule.component),'COMPONENT');
 const form=single(all(fn,n=>element(n,'form')),'FORM');
 if(binding(opening(form),'onSubmit')!==rule.handler||!safeAttributes(opening(form)))throw Error('FORM_REVIEW_SUBMIT_BINDING');
 const handler=single(all(fn,n=>ts.isFunctionDeclaration(n)&&n.name?.text===rule.handler),'HANDLER');
 const post=single(all(handler,n=>ts.isCallExpression(n)&&n.expression.getText()==='postJson'),'POST_CALL');
 const eventName=handler.parameters[0]?.name.getText();
 const prevent=single(all(handler,n=>ts.isCallExpression(n)&&n.expression.getText()===eventName+'.preventDefault'),'PREVENT_DEFAULT');
 if(prevent.getStart()>post.getStart())throw Error('FORM_REVIEW_PREVENT_DEFAULT');
 if(!ts.isStringLiteral(post.arguments[0])||post.arguments[0].text!==rule.endpoint||!ts.isObjectLiteralExpression(post.arguments[1]))throw Error('FORM_REVIEW_ENDPOINT');
 const payload=post.arguments[1].properties;
 if(payload.some(p=>!ts.isPropertyAssignment(p)&&!ts.isShorthandPropertyAssignment(p)))throw Error('FORM_REVIEW_PAYLOAD');
 const actual=Object.fromEntries(payload.map(p=>[p.name.getText(),ts.isShorthandPropertyAssignment(p)?p.name.getText():p.initializer.getText()]));
 if(Object.keys(actual).length!==payload.length||Object.keys(actual).length!==Object.keys(rule.payload).length||Object.entries(rule.payload).some(([k,v])=>compact(actual[k]??'')!==compact(v)))throw Error('FORM_REVIEW_PAYLOAD');
 const button=single(all(form,n=>element(n,'button')),'BUTTON');
 const buttonOpening=opening(button);
 if(binding(buttonOpening,'disabled')!==rule.busyVariable||!safeAttributes(buttonOpening))throw Error('FORM_REVIEW_BUSY_GUARD');
 const label=single(all(button,n=>ts.isConditionalExpression(n)),'DYNAMIC_LABEL');
 if(label.condition.getText()!==rule.busyVariable||!ts.isStringLiteral(label.whenTrue)||!ts.isStringLiteral(label.whenFalse)||label.whenTrue.text!==rule.busyLabel||label.whenFalse.text!==rule.label)throw Error('FORM_REVIEW_BUTTON_LABEL');
 const controls=rule.fields.map(field=>{
  const control=single(all(form,n=>element(n,field.element)&&binding(opening(n),'value')===rule.stateVariable+'.'+field.state),'CONTROL_'+field.state.toUpperCase());
  if(!safeAttributes(opening(control)))throw Error('FORM_REVIEW_CONTROL_ATTRIBUTES');
  const required=attribute(opening(control),'required');
  const requiredValue=!required?false:!required.initializer?true:required.initializer.expression?.kind===ts.SyntaxKind.TrueKeyword?true:required.initializer.expression?.kind===ts.SyntaxKind.FalseKeyword?false:null;
  if(requiredValue===null||requiredValue!==field.required)throw Error('FORM_REVIEW_REQUIRED_FIELD');
  if(field.visibleWhen){
   single(all(form,n=>ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&compact(n.left.getText())===compact(field.visibleWhen)&&all(n.right,x=>x===control).length===1),'CONDITIONAL_FIELD');
  }
  return {state:field.state,element:field.element,htmlRequired:field.required,visibleWhen:field.visibleWhen??null};
 });
 const helper=single(all(api,n=>ts.isFunctionDeclaration(n)&&n.name?.text==='postJson'),'API_HELPER');
 const fetchCall=single(all(helper,n=>ts.isCallExpression(n)&&n.expression.getText()==='fetch'),'FETCH');
 if(fetchCall.arguments[0]?.getText()!=='url'||!ts.isObjectLiteralExpression(fetchCall.arguments[1]))throw Error('FORM_REVIEW_FETCH_ARGUMENTS');
 const props=fetchCall.arguments[1].properties;
 if(props.some(p=>!ts.isPropertyAssignment(p)))throw Error('FORM_REVIEW_HTTP_CONTRACT');
 const options=Object.fromEntries(props.map(p=>[p.name.getText(),p.initializer]));
 if(Object.keys(options).length!==props.length)throw Error('FORM_REVIEW_HTTP_CONTRACT');
 if(!options.method||!ts.isStringLiteral(options.method)||options.method.text!=='POST'||!options.credentials||!ts.isStringLiteral(options.credentials)||options.credentials.text!=='same-origin'||compact(options.body?.getText()??'')!=='JSON.stringify(body)')throw Error('FORM_REVIEW_HTTP_CONTRACT');
 return {component:rule.component,uiPermissionObserved:rule.permission,submitHandler:rule.handler,endpoint:rule.endpoint,httpMethod:'POST',credentials:'same-origin',button:{label:rule.label,busyVariable:rule.busyVariable,busyLabel:rule.busyLabel},controls,payloadBindings:actual,
  codeExecuted:false,endpointCalled:false,authorizationCertified:false};
}
export async function reviewFormContracts(ledger,{pages,sources,root=process.cwd()}){
 if(!keys(ledger,['version','ownerApproved','independent','corpusHash','forms'])||ledger.version!=='nara-form-review-v1'||ledger.ownerApproved!==false||ledger.independent!==false||ledger.corpusHash!==hash(sources)||!Array.isArray(ledger.forms))throw Error('FORM_REVIEW_INVALID_LEDGER');
 const records=[],ids=new Set();
 for(const rule of ledger.forms){
  if(!keys(rule,['id','component','componentImport','handler','permission','endpoint','label','busyVariable','busyLabel','stateVariable','payload','fields','faqs','codeEvidence'])||
   typeof rule.id!=='string'||!/^[a-z_][a-z0-9_]{0,60}$/.test(rule.id)||ids.has(rule.id)||!rule.payload||typeof rule.payload!=='object'||Object.values(rule.payload).some(v=>typeof v!=='string')||
   !Array.isArray(rule.fields)||!Array.isArray(rule.faqs)||!keys(rule.codeEvidence,['page','component','api'])||
   new Set(rule.fields.map(f=>f.state)).size!==rule.fields.length||
   rule.fields.some(f=>!keys(f,['state','element','required','visibleWhen'])||typeof f.state!=='string'||typeof f.required!=='boolean'||(f.visibleWhen!==undefined&&typeof f.visibleWhen!=='string')||!['select','input','textarea'].includes(f.element)))throw Error('FORM_REVIEW_INVALID_RULE');
  ids.add(rule.id);
  const texts={};for(const kind of ['page','component','api'])texts[kind]=(await verifyCodeEvidence(rule.codeEvidence[kind],root)).text;
  const contract=inspectFormSyntax(rule,texts);
  const faqs=rule.faqs.map(f=>{
   if(!keys(f,['url','faqIndex','question','answer','pageHash'])||!Number.isInteger(f.faqIndex)||f.faqIndex<0||typeof f.question!=='string'||typeof f.answer!=='string')throw Error('FORM_REVIEW_INVALID_FAQ');
   const page=pages.find(p=>p.url===f.url),source=sources.find(s=>s.url===f.url);
   if(!page||!source||!allowedNeuralPage(page)||hash(page)!==source.sha256||f.pageHash!==source.sha256||!page.text.includes(f.question+' '+f.answer))throw Error('FORM_REVIEW_NONLITERAL_FAQ');
   return {...f,conditionalSessionMentioned:/\bjornada\b/i.test(f.answer)};
  });
  records.push({id:rule.id,contract,faqs,independentReview:'pending',ownerApproved:false,equivalenceEstablished:false,automaticTrainingAllowed:false,automaticPublicationAllowed:false});
 }
 return {version:'nara-form-contract-review-v1',rulesHash:hash(ledger),corpusHash:ledger.corpusHash,formsVerified:records.length,records,
  labelChangesApplied:0,trainingPerformed:false,runtimeIntegrated:false,productionApproved:false,
  limitation:'Pinned source syntax and literal FAQ review only. UI visibility is not API authorization or authenticated QA; no equivalence approval or training permission.'};
}
