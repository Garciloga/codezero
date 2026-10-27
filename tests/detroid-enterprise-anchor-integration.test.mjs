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
