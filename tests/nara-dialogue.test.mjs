import test from 'node:test';
import assert from 'node:assert/strict';
import {inferNaraRouting,getNaraConversationTurn,naraNewFollowupArticles,naraDiagnosticPrompt,NARA_MAX_TURNS} from '../lib/nara-dialogue.mjs';
const faqs=[{question:'Recuperar contraseña',answer:'Usa recuperar acceso.',category:'Cuenta y acceso',keywords:['login']}];
test('Nara keeps a deterministic conversation across separate messages',()=>{
  assert.equal(NARA_MAX_TURNS,4);
  const initial=getNaraConversationTurn(['No recuerdo mi contraseña'],faqs);
  assert.equal(initial.complete,false);
  assert.equal(initial.articles[0].answer,faqs[0].answer);
  assert.match(initial.question,/intentando hacer/);
  const next=getNaraConversationTurn(['No recuerdo mi contraseña','Intentaba entrar al portal'],faqs);
  assert.match(next.question,/Qué ocurrió/);
  assert.equal(next.articles.length,0);
  const later=getNaraConversationTurn(['No recuerdo mi contraseña','Intentaba entrar al portal','Dice acceso denegado']);
  assert.equal(later.complete,true);
  assert.match(later.response,/no he modificado|No he modificado/);
});
test('Nara identifies only known categories and affected modules',()=>{
  assert.deepEqual(inferNaraRouting(['La APK no abre en mi Android']),{category:'tecnico',affectedModule:'android',label:'Android'});
  assert.equal(inferNaraRouting(['No puedo pagar mi suscripción']).category,'facturacion');
  assert.equal(inferNaraRouting(['Mi contraseña no funciona']).affectedModule,'account');
  assert.equal(inferNaraRouting(['Mi diploma está incorrecto']).affectedModule,'certificates');
  assert.equal(inferNaraRouting(['Prisma no carga']).affectedModule,'other');
});
test('Unknown issues and ambiguous categories do not get a made-up classification',()=>{
  assert.equal(inferNaraRouting(['Me sucede algo inesperado']),null);
  assert.equal(inferNaraRouting(['No puedo ingresar a mi cuenta y tengo problemas con mi factura']),null);
});
test('First message has priority over unrelated context in followup',()=>{
  assert.equal(inferNaraRouting(['Mi factura tiene un cobro incorrecto','También tengo Android']).affectedModule,'billing');
});
test('No false matches inside unrelated words',()=>{
  assert.equal(inferNaraRouting(['Mi plantilla está dañada']),null);
});
test('Input and turn counts are bounded',()=>{
  assert.equal(getNaraConversationTurn([],faqs),null);
  assert.equal(getNaraConversationTurn(['x'.repeat(281)],faqs),null);
  assert.equal(getNaraConversationTurn(['1','2','3','4','5'],faqs),null);
  assert.equal(inferNaraRouting(['x'.repeat(281)]),null);
});

test('Nara adds targeted account and billing questions without asking for sensitive data',()=>{
  const account=getNaraConversationTurn(['No recuerdo mi contraseña'],faqs);
  assert.match(account.question,/contraseñas ni códigos/);
  const billing=getNaraConversationTurn(['Me llegó un cobro inesperado'],faqs);
  assert.match(billing.question,/datos bancarios/);
  const next=getNaraConversationTurn(['Me llegó un cobro inesperado','Intentaba consultar mi factura'],faqs);
  assert.match(next.question,/números de tarjeta/);
  assert.equal(naraDiagnosticPrompt(null,1),'Para ayudarte mejor, ¿qué estabas intentando hacer exactamente?');
});
test('Nara never confirms actions nor invents solutions during diagnosis',()=>{
  for(const turns of [['Problema no clasificado'],['Problema no clasificado','Intenté guardar'],['Problema no clasificado','Intenté guardar','Me salió un error']]){
    const r=getNaraConversationTurn(turns,[]);
    assert.equal(r.articles.length,0);
    assert.doesNotMatch(r.response,/tu ticket fue creado|ya resolví/i);
  }
});

test('Nara discovers verified help when the second user message clarifies the issue',()=>{
  const articles=[{question:'¿Cómo abrir un ticket de soporte?',answer:'Abre el formulario de soporte.',category:'Guía de Nara',keywords:['crear ticket','abrir ticket']}];
  const first=getNaraConversationTurn(['No entiendo qué hacer'],articles);
  assert.deepEqual(first.articles,[]);
  const second=getNaraConversationTurn(['No entiendo qué hacer','Necesito crear ticket de soporte'],articles);
  assert.equal(second.articles.length,1);
  assert.equal(second.articles[0].question,articles[0].question);
  assert.match(second.response,/información revisada/);
});
test('Nara does not repeat an article already offered in a prior turn',()=>{
  const articles=[{question:'¿Cómo abrir un ticket de soporte?',answer:'Abre el formulario de soporte.',category:'Guía de Nara',keywords:['crear ticket','abrir ticket']}];
  const first=getNaraConversationTurn(['Quiero crear ticket de soporte'],articles);
  assert.equal(first.articles.length,1);
  const second=getNaraConversationTurn(['Quiero crear ticket de soporte','Intentaba abrir ticket'],articles);
  assert.deepEqual(second.articles,[]);
});
test('Nara can discover a new article in a third or fourth message without exceeding two',()=>{
  const articles=[
    {question:'¿Cómo abrir un ticket?',answer:'Revisa el formulario.',category:'Guía de Nara',keywords:['abrir ticket']},
    {question:'¿Cómo responder un ticket?',answer:'Entra al caso.',category:'Guía de Nara',keywords:['responder ticket']},
    {question:'¿Cómo consultar un ticket?',answer:'Abre Mis tickets.',category:'Guía de Nara',keywords:['consultar ticket']}
  ];
  const turns=['Tengo una duda','No sé si está relacionado','Quiero responder ticket','Ahora quiero consultar ticket'];
  const third=getNaraConversationTurn(turns.slice(0,3),articles);
  assert.ok(third.articles.some(x=>x.question.includes('responder')));
  const fourth=getNaraConversationTurn(turns,articles);
  assert.ok(fourth.articles.some(x=>x.question.includes('consultar')));
  assert.ok(third.articles.length<=2 && fourth.articles.length<=2);
});
test('Follow-up recommendations fail closed for invalid turns and unrelated messages',()=>{
  assert.deepEqual(getNaraConversationTurn(['Pregunta sin relación','Extraterrestre lunar'],faqs).articles,[]);
  assert.equal(getNaraConversationTurn(['Hola','x'.repeat(281)],faqs),null);
  assert.deepEqual(naraNewFollowupArticles(['Hola',''],faqs),[]);
  assert.deepEqual(naraNewFollowupArticles(['Hola','Quiero abrir ticket'],null),[]);
});

test('A common support keyword alone cannot trigger an unrelated follow-up article',()=>{
 const articles=[
  {question:'¿Cómo crear un ticket?',answer:'Abre soporte.',category:'Guía de Nara',keywords:['crear ticket']},
  {question:'¿Cómo consultar un ticket?',answer:'Abre tus casos.',category:'Guía de Nara',keywords:['consultar ticket']}
 ];
 const follow=getNaraConversationTurn(['Tengo una duda','Necesito crear ticket'],articles);
 assert.deepEqual(follow.articles.map(x=>x.question),['¿Cómo crear un ticket?']);
 const onlyGeneric=getNaraConversationTurn(['Tengo una duda','Ticket soporte'],articles);
 assert.deepEqual(onlyGeneric.articles,[]);
});
