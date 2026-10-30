import test from 'node:test';
import assert from 'node:assert/strict';
import {getNaraVerifiedArticleAction} from '../lib/nara-article-actions.mjs';
import {getNaraVerifiedSupportTopics} from '../lib/nara-verified-support-topics.mjs';
import {NARA_PREPARE_BUTTON_LABEL} from '../lib/nara-support-copy.mjs';

const topics=getNaraVerifiedSupportTopics();
test('The verified ticket-creation guide uses the exact label shown by Nara',()=>{
  assert.match(topics[0].answer,new RegExp(NARA_PREPARE_BUTTON_LABEL));
  assert.doesNotMatch(topics[0].answer,/Preparar ticket con mi consulta/);
});
test('Four reviewed workflow answers offer only trusted internal destinations',()=>{
  const actions=topics.map(getNaraVerifiedArticleAction);
  assert.equal(actions.filter(Boolean).length,4);
  for(const action of actions.filter(Boolean)){
    assert.equal(action.href,'/help/tickets');
    assert.ok(action.label.length>=10);
    assert.equal(Object.isFrozen(action),true);
    assert.doesNotMatch(action.href,/^https?:|^\/\//);
  }
  assert.match(actions[0].label,/sin copiar la conversación/);
});
test('Non-action articles remain free from misleading buttons',()=>{
  for(const index of [4,5,6])assert.equal(getNaraVerifiedArticleAction(topics[index]),null);
});
test('Unreviewed or altered FAQ records cannot inject an action or external destination',()=>{
  const known=topics[1];
  for(const faq of [null,undefined,{},Object.create(null),{question:'constructor'},
    {...known,answer:known.answer+' custom instructions'},
    {...known,category:'Guía de Nara revisada'},
    {question:'¿Dónde consulto el estado de mis tickets?',answer:'Entra en https://evil.example',category:'Guía de Nara'},
    {...known,href:'https://evil.example',label:'Enlace externo',answer:'Modificado'}
  ]) assert.equal(getNaraVerifiedArticleAction(faq),null);
});
test('Caller-controlled properties cannot change the destination of an approved answer',()=>{
  const faq={...topics[1],href:'javascript:alert(1)',url:'https://evil.example',label:'Otro enlace'};
  const action=getNaraVerifiedArticleAction(faq);
  assert.deepEqual(action,{href:'/help/tickets',label:'Ver mis tickets'});
  assert.equal(action,getNaraVerifiedArticleAction(topics[1]));
});
