import test from 'node:test';
import assert from 'node:assert/strict';
import {assessNaraInput} from '../lib/nara-input-safety.mjs';
test('Ordinary troubleshooting messages can enter the Nara conversation',()=>{
  for(const message of [
    'No puedo iniciar sesión en Garciloga',
    'Olvidé mi contraseña y necesito ayuda',
    'La app Android se cierra al iniciar',
    'Necesito consultar el estado de mi ticket'
  ]) assert.deepEqual(assessNaraInput(message),{allowed:true,warning:null});
});
test('Credential assignments are blocked before entering the conversation log',()=>{
  for(const secret of [
    'Mi contraseña: Secret123456',
    'API_KEY=some-secret-value-123',
    'Bearer abcdefghijklmnopqrstuvwxyz12345',
    'sk_live_1234567890abcdefghijklmnopqrstuvwxyz'
  ]){
    const result=assessNaraInput(secret);
    assert.equal(result.allowed,false);
    assert.match(result.warning,/Corrígelo antes de enviarlo/);
    assert.ok(!result.warning.includes(secret));
  }
});
test('Potential valid payment cards are blocked without echoing numbers',()=>{
  const result=assessNaraInput('Mi tarjeta es 4111 1111 1111 1111');
  assert.equal(result.allowed,false);
  assert.ok(!JSON.stringify(result).includes('4111'));
});
test('Empty, invalid and oversized text cannot pass the preflight',()=>{
  assert.deepEqual(assessNaraInput(''),{allowed:false,warning:null});
  assert.deepEqual(assessNaraInput('  '),{allowed:false,warning:null});
  for(const value of [null,{},42,'x'.repeat(281)]){
    const result=assessNaraInput(value);
    assert.equal(result.allowed,false);
    assert.ok(result.warning);
  }
});
test('The local preflight never changes any earlier message or source text',()=>{
  const messages=['No puedo iniciar sesión'];
  const current='password: UltraSecret123';
  const snapshot=JSON.stringify(messages);
  assert.equal(assessNaraInput(current).allowed,false);
  assert.equal(JSON.stringify(messages),snapshot);
  assert.equal(current,'password: UltraSecret123');
});
