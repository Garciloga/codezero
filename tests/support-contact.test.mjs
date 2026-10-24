import test from 'node:test';
import assert from 'node:assert/strict';
import {supportContact} from '../lib/support-contact.mjs';

test('confirmed institutional channels are identical for contact and global support',()=>{
  assert.deepEqual(supportContact({}),{email:'codesceroofficial@gmail.com',emailHref:'mailto:codesceroofficial@gmail.com',whatsappHref:'https://wa.me/525533881002'});
});
test('empty configuration disables a channel instead of silently using an old contact',()=>{
  assert.deepEqual(supportContact({GARCILOGA_SUPPORT_EMAIL:'',GARCILOGA_SUPPORT_WHATSAPP:''}),{email:null,emailHref:null,whatsappHref:null});
});
test('configuration rejects header injection, scripts, URLs and malformed phone numbers',()=>{
  for(const email of ['a@example.com\r\nBcc:x@example.com','a@example.com?subject=secret','javascript:alert(1)','x','x@bad..com']) {
    const value=supportContact({GARCILOGA_SUPPORT_EMAIL:email});
    assert.equal(value.emailHref,null,email);
  }
  for(const phone of ['https://wa.me/123456789','+012345678','5533 881002','123','+525533881002?text=secret','1'.repeat(16)]) {
    assert.equal(supportContact({GARCILOGA_SUPPORT_WHATSAPP:phone}).whatsappHref,null,phone);
  }
});
test('operator overrides remain public contact links with no account data',()=>{
  assert.deepEqual(supportContact({GARCILOGA_SUPPORT_EMAIL:' support@example.org ',GARCILOGA_SUPPORT_WHATSAPP:' +525512345678 '}),{email:'support@example.org',emailHref:'mailto:support@example.org',whatsappHref:'https://wa.me/525512345678'});
});
