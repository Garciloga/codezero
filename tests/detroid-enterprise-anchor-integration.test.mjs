import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {validateEditorContent} from '../lib/detroid/enterprise/editor.ts';
const approved={id:'approved_template',version:1,status:'approved',scope:{kind:'global'},scenario:FIRST_CHAPTER};
function candidate(){
 const scenario=structuredClone(FIRST_CHAPTER);
 scenario.id='corporate_case';scenario.version=1;
 return {organizationId:'tenant_a',teamId:null,id:scenario.id,version:1,templateId:approved.id,templateVersion:approved.version,
  scenario,sourceDeclaration:'synthetic',
  actors:[{id:'mentor',fictionalRole:'Supervisora ficticia',goal:'Examinar riesgos y resultados'}],
  constraints:[],
  rubrics:[{id:'rubric',criterion:'Explicar la decisión',evidenceToReview:'Justificación observada',requiresHumanReview:true}],
  bindings:{nodeActors:{request:['mentor']},choiceConstraints:{}}};
}
const promise=input=>input.scenario.nodes.find(node=>node.id==='request').choices.find(choice=>choice.id==='promise');
test('corporate editor preserves the verified template graph and never writes to source',()=>{
 const before=JSON.stringify(approved),result=validateEditorContent(candidate(),approved);
 assert.equal(result.scenario.id,'corporate_case');
 assert.equal(result.scenario.nodes.length,FIRST_CHAPTER.nodes.length);
 assert.equal(JSON.stringify(approved),before);
 assert.equal(Object.hasOwn(result,'validatedLevel'),false);
 assert.equal(Object.hasOwn(result,'certificate'),false);
});
test('corporate editor blocks changes to approved immediate consequences',()=>{
 const input=candidate();promise(input).delta.trust=999;
 assert.throws(()=>validateEditorContent(input,approved),/INVALID_EDITOR_INPUT/);
});
test('corporate editor blocks changes to approved graph edges',()=>{
 const input=candidate();promise(input).next='coordination';
 assert.throws(()=>validateEditorContent(input,approved),/INVALID_EDITOR_INPUT/);
});
test('corporate editor blocks changes to approved deferred consequences',()=>{
 const input=candidate();promise(input).later[0].delta.risk=999;
 assert.throws(()=>validateEditorContent(input,approved),/INVALID_EDITOR_INPUT/);
});
test('corporate editor blocks removing an approved choice',()=>{
 const input=candidate();const node=input.scenario.nodes.find(node=>node.id==='request');
 node.choices=node.choices.filter(choice=>choice.id!=='promise');
 assert.throws(()=>validateEditorContent(input,approved),/INVALID_EDITOR_INPUT/);
});
test('corporate editor can extend a valid template without altering approved decisions',()=>{
 const input=candidate(),request=input.scenario.nodes.find(node=>node.id==='request');
 request.title='La empresa ficticia solicita una decisión justificada.';
 request.choices[0].label='Investigar el contexto empresarial ficticio antes de prometer un plazo.';
 request.choices.push({id:'additional',label:'Consultar un segundo equipo antes de responder.',
  next:'commitment',delta:{capacity:-2}});
 const result=validateEditorContent(input,approved);
 assert.equal(result.scenario.nodes.find(node=>node.id==='request').choices.length,4);
});

test('editor safely routes an approved choice through a new intermediate node',()=>{
 const input=candidate();
 const first=input.scenario.nodes.find(node=>node.id==='request');
 first.choices.find(choice=>choice.id==='investigate').next='consult_first';
 input.scenario.nodes.push({id:'consult_first',title:'Revisión interna ficticia del caso',
  choices:[{id:'return_to_template',label:'Retomar el diagnóstico del caso',
   next:'findings',delta:{capacity:-2}}]});
 input.bindings.nodeActors.consult_first=['mentor'];
 const accepted=validateEditorContent(input,approved);
 assert.equal(accepted.scenario.nodes.length,FIRST_CHAPTER.nodes.length+1);
});
test('editor rejects a new intermediate path that bypasses the approved destination',()=>{
 const input=candidate();
 const first=input.scenario.nodes.find(node=>node.id==='request');
 first.choices.find(choice=>choice.id==='investigate').next='consult_first';
 input.scenario.nodes.push({id:'consult_first',title:'Revisión interna ficticia del caso',
  choices:[{id:'bypass',label:'Saltar el diagnóstico de la plantilla',
   next:'coordination',delta:{capacity:-2}}]});
 // Keep the original findings node reachable, so the native DAG validator
 // passes and it is specifically the protected target invariant that denies.
 first.choices.push({id:'retain_findings',label:'Consultar el diagnóstico original del caso.',
  next:'findings',delta:{}});
 input.bindings.nodeActors.consult_first=['mentor'];
 assert.throws(()=>validateEditorContent(input,approved),/INVALID_EDITOR_INPUT/);
});
test('editor can append new delayed effects but cannot replace approved effects',()=>{
 const input=candidate();
 input.scenario.nodes.find(node=>node.id==='request').choices.find(choice=>choice.id==='investigate')
   .later=[{at:'review',delta:{capacity:-2}}];
 const accepted=validateEditorContent(input,approved);
 assert.equal(accepted.scenario.nodes[0].choices[0].later[0].at,'review');
});
