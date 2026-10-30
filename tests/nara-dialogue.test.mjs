import test from 'node:test';
import assert from 'node:assert/strict';
import {inferNaraRouting,getNaraConversationTurn,naraDiagnosticPrompt,NARA_MAX_TURNS} from '../lib/nara-dialogue.mjs';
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
