import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectNaraSensitiveDetails} from '../lib/nara-privacy-check.mjs';

test('A complaint about a forgotten password is not a leaked password',()=>{
  assert.deepEqual(inspectNaraSensitiveDetails(['Mi contraseña no funciona','Necesito recuperar mi cuenta']),[]);
});
test('Local gate detects credential assignments and never repeats their values',()=>{
  const cases=['Contraseña: Test1234!','token = 123456789abcd','password es Asecret123','cvv: 1234','api_key: testsecret123'];
  for(const value of cases){
    const warnings=inspectNaraSensitiveDetails([value]);
    assert.equal(warnings.length,1,value);
    assert.equal(warnings[0],'Posible contraseña, código o clave de acceso');
    assert.ok(!warnings.join(' ').includes(value));
  }
});
test('Potential payment cards are detected using checksum, not merely length',()=>{
  assert.deepEqual(inspectNaraSensitiveDetails(['Mi tarjeta es 4111 1111 1111 1111']),['Posible número de tarjeta de pago']);
  assert.deepEqual(inspectNaraSensitiveDetails(['El error es 1234567890123456']),[]);
});
test('Unknown invalid input fails closed and does not leak raw user input',()=>{
  assert.deepEqual(inspectNaraSensitiveDetails(['x'.repeat(281)]),['Datos inválidos']);
  assert.deepEqual(inspectNaraSensitiveDetails(['a','b','c','d','e']),['Datos inválidos']);
  assert.deepEqual(inspectNaraSensitiveDetails([null]),['Datos inválidos']);
  assert.equal(Object.isFrozen(inspectNaraSensitiveDetails(['contraseña: Abcd1234'])),true);
});
test('Sensitive values in later dialogue turns are still detected',()=>{
  assert.equal(inspectNaraSensitiveDetails(['Necesito ayuda','Estoy intentando recuperar mi acceso','Contraseña=secretValue123']).length,1);
});
test('Keys and bearer tokens are blocked even without a field label',()=>{
  assert.equal(inspectNaraSensitiveDetails(['Bearer eyJxYWQiOiJ4In0.eyJzdWIiOiJ4In0.signaturevalue123456']).length,1);
  assert.equal(inspectNaraSensitiveDetails(['sk_live_1234567890abcdefghijklmnopqrstuvwxyz']).length,1);
});
