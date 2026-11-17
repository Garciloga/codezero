// Bounded interpretation of verified expressions with synthetic state only.
// Never evals/imports application code; date conversion remains symbolic.
import ts from 'typescript';
import {hash} from './nara-neural-dataset.mjs';
import {reviewFormContracts} from './nara-form-review.mjs';
import {verifyCodeEvidence} from './nara-author-review.mjs';
const forbidden=new Set(['__proto__','prototype','constructor']);
export function evaluateStaticExpression(text,values){
 if(typeof text!=='string'||text.length>2000)throw Error('FORM_CONTEXT_INVALID_EXPRESSION');
 const file=ts.createSourceFile('expression.ts','const value=('+text+');',ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 if(file.parseDiagnostics.length||file.statements.length!==1||!ts.isVariableStatement(file.statements[0])||file.statements[0].declarationList.declarations.length!==1)throw Error('FORM_CONTEXT_INVALID_EXPRESSION');
 let budget=128;
 const evaluate=n=>{
  if(!n||--budget<0)throw Error('FORM_CONTEXT_EXPRESSION_LIMIT');
  if(ts.isParenthesizedExpression(n))return evaluate(n.expression);
  if(ts.isStringLiteral(n))return n.text;
  if(ts.isNumericLiteral(n))return Number(n.text);
  if(n.kind===ts.SyntaxKind.TrueKeyword)return true;
  if(n.kind===ts.SyntaxKind.FalseKeyword)return false;
  if(n.kind===ts.SyntaxKind.NullKeyword)return null;
  if(ts.isIdentifier(n)){
   if(n.text==='undefined')return undefined;
   if(forbidden.has(n.text)||!Object.hasOwn(values,n.text))throw Error('FORM_CONTEXT_UNKNOWN_IDENTIFIER');
   return values[n.text];
  }
  if(ts.isPropertyAccessExpression(n)){
   const object=evaluate(n.expression),key=n.name.text;
   if(forbidden.has(key)||!object||typeof object!=='object'||!Object.hasOwn(object,key))throw Error('FORM_CONTEXT_UNKNOWN_PROPERTY');
   return object[key];
  }
  if(ts.isConditionalExpression(n))return evaluate(n.condition)?evaluate(n.whenTrue):evaluate(n.whenFalse);
  if(ts.isBinaryExpression(n)){
   const left=evaluate(n.left);
   switch(n.operatorToken.kind){
    case ts.SyntaxKind.BarBarToken:return left||evaluate(n.right);
    case ts.SyntaxKind.AmpersandAmpersandToken:return left&&evaluate(n.right);
    case ts.SyntaxKind.EqualsEqualsEqualsToken:return left===evaluate(n.right);
    case ts.SyntaxKind.ExclamationEqualsEqualsToken:return left!==evaluate(n.right);
   }
  }
  if(ts.isCallExpression(n)&&n.arguments.length===0&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='toISOString'&&
   ts.isNewExpression(n.expression.expression)&&n.expression.expression.expression.getText()==='Date'&&n.expression.expression.arguments?.length===1){
   evaluate(n.expression.expression.arguments[0]);
   return {kind:'date_conversion_deferred'};
  }
  throw Error('FORM_CONTEXT_UNSUPPORTED_EXPRESSION');
 };
 return evaluate(file.statements[0].declarationList.declarations[0].initializer);
}
function declaredKeys(text,name){
 const file=ts.createSourceFile('component.tsx',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),found=[];
 const visit=n=>{
  if(ts.isVariableDeclaration(n)&&n.name.getText()===name){
   let value=n.initializer;while(value&&ts.isAsExpression(value))value=value.expression;
   if(value&&ts.isArrayLiteralExpression(value)&&value.elements.every(e=>ts.isArrayLiteralExpression(e)&&ts.isStringLiteral(e.elements[0])))found.push(value.elements.map(e=>e.elements[0].text));
  }
  ts.forEachChild(n,visit);
 };visit(file);
 if(found.length!==1)throw Error('FORM_CONTEXT_OPTIONS_CHANGED');return found[0];
}
export function projectFormContext(contract,scenario,{types,reasons}){
 const allowed=['id','type','permission','hasSession','hasTimestamp','hasReason','hasComment','expected'];
 if(!scenario||Object.keys(scenario).some(k=>!allowed.includes(k))||typeof scenario.id!=='string'||!types.includes(scenario.type)||!reasons.length||
  !/^[a-z0-9_]{1,60}$/.test(scenario.id)||['permission','hasSession','hasTimestamp','hasReason','hasComment'].some(k=>typeof scenario[k]!=='boolean'))throw Error('FORM_CONTEXT_INVALID_SCENARIO');
 const f={type:scenario.type,session:scenario.hasSession?'synthetic_session':'',at:scenario.hasTimestamp?'synthetic_time':'',reason:scenario.hasReason?reasons[0]:'',comment:scenario.hasComment?'synthetic_comment':''};
 const values={f,ctx:{canEditTimeTracking:scenario.permission},organizationId:{kind:'context_not_loaded'}};
 const visible=evaluateStaticExpression(contract.uiPermissionObserved,values);
 if(typeof visible!=='boolean')throw Error('FORM_CONTEXT_NONBOOLEAN_VISIBILITY');
 const controls=contract.controls.map(c=>({state:c.state,visible:visible&&(c.visibleWhen?evaluateStaticExpression(c.visibleWhen,values):true),htmlRequired:c.htmlRequired}));
 const missing=controls.filter(c=>c.visible&&c.htmlRequired&&!f[c.state]).map(c=>c.state);
 const payload=visible?Object.fromEntries(Object.entries(contract.payloadBindings).map(([k,v])=>[k,evaluateStaticExpression(v,values)])):null;
 const present=key=>!!payload&&payload[key]!==undefined;
 return {id:scenario.id,type:scenario.type,formVisible:visible,sessionVisible:controls.find(c=>c.state==='session')?.visible??false,
  sessionPayloadPresent:present('workSessionId'),breakKind:payload?.breakKind??null,missingHtmlRequired:missing,
  requestedTimeState:!payload?'not_projected':payload.requestedAtUtc?.kind==='date_conversion_deferred'?'conversion_deferred':payload.requestedAtUtc===''?'empty_string':'unsupported',
  reasonPayloadNonempty:!!payload?.reasonCode,commentPayloadPresent:present('comment'),payloadKeys:payload?Object.keys(payload).filter(present):[],
  controls,applicationCodeExecuted:false,endpointCalled:false,apiAuthorization:'NOT_TESTED',businessValidity:'NOT_EVALUATED'};
}
export async function reviewFormContexts(ledger,fixture,context){
 if(Object.keys(fixture).some(k=>!['version','rulesHash','formId','independent','usedForTraining','limitation','cases'].includes(k))||fixture.version!=='nara-form-context-cases-v1'||fixture.rulesHash!==hash(ledger)||fixture.independent!==false||fixture.usedForTraining!==false||!Array.isArray(fixture.cases)||fixture.cases.length<1||fixture.cases.length>100||new Set(fixture.cases.map(c=>c.id)).size!==fixture.cases.length)throw Error('FORM_CONTEXT_INVALID_FIXTURE');
 const verified=await reviewFormContracts(ledger,context),record=verified.records.find(r=>r.id===fixture.formId),rule=ledger.forms.find(r=>r.id===fixture.formId);
 if(!record||!rule)throw Error('FORM_CONTEXT_UNKNOWN_FORM');
 const component=(await verifyCodeEvidence(rule.codeEvidence.component,context.root??process.cwd())).text;
 const options={types:declaredKeys(component,'TYPES'),reasons:declaredKeys(component,'REASONS')};
 const records=fixture.cases.map(c=>{
  const result=projectFormContext(record.contract,c,options);
  if(!c.expected||typeof c.expected!=='object'||Array.isArray(c.expected)||Object.keys(c.expected).some(k=>!['formVisible','sessionVisible','sessionPayloadPresent','breakKind','missingHtmlRequired','requestedTimeState','reasonPayloadNonempty','commentPayloadPresent','payloadKeys'].includes(k)))throw Error('FORM_CONTEXT_MISSING_EXPECTATION');
  const mismatches=Object.entries(c.expected).filter(([key,value])=>!Object.hasOwn(result,key)||hash(result[key])!==hash(value)).map(([key])=>key);
  const faqContext=record.faqs.map(f=>({url:f.url,faqIndex:f.faqIndex,sessionMentioned:f.conditionalSessionMentioned,
   finding:!result.formVisible?'ui_visibility_context_required':result.sessionVisible&&!f.conditionalSessionMentioned?'review_conditional_session_context':'no_session_omission_identified_in_this_projection',equivalenceApproved:false}));
  return {...result,faqContext,pass:!mismatches.length,mismatches};
 });
 return {version:'nara-form-context-review-v1',rulesHash:hash(ledger),fixtureHash:hash(fixture),formId:fixture.formId,
  cases:records.length,passed:records.filter(r=>r.pass).length,records,options,
  independent:false,usedForTraining:false,trainingPerformed:false,labelChangesApplied:0,runtimeIntegrated:false,productionApproved:false,
  limitation:'Synthetic source-derived projections only. Not browser behavior, date/timezone conversion, API validation, tenant isolation or authenticated QA. No actual payload or context identifiers are persisted.'};
}
