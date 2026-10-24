import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {encryptMobileNote,decryptMobileNote,validEncryptedNote,
  MOBILE_NOTE_TTL_MS} from "../lib/mobile-offline-crypto.ts";

const account="638e2b83-8874-4d75-9e52-4ee338546001";
const other="638e2b83-8874-4d75-9e52-4ee338546002";
const pass="esta es una frase privada fuerte para estudiar";
const text="Mi nota personal sobre mi ruta; no es una calificación.";

test("Offline notes are encrypted, account-scoped and recoverable only with passphrase",async()=>{
  const encrypted=await encryptMobileNote(account,text,pass,Date.UTC(2026,9,23));
  assert.equal(validEncryptedNote(encrypted),true);
  assert.equal(encrypted.expiresAt-encrypted.createdAt,MOBILE_NOTE_TTL_MS);
  assert.equal(JSON.stringify(encrypted).includes(text),false);
  assert.equal(await decryptMobileNote(encrypted,account,pass,Date.UTC(2026,9,24)),text);
  await assert.rejects(decryptMobileNote(encrypted,other,pass,Date.UTC(2026,9,24)),/VAULT_NOT_AVAILABLE/);
  await assert.rejects(decryptMobileNote(encrypted,account,"incorrect-password-long",Date.UTC(2026,9,24)),/UNLOCK_FAILED/);
  await assert.rejects(decryptMobileNote(encrypted,account,pass,encrypted.expiresAt),/VAULT_EXPIRED/);
});

test("Mobile vault rejects unauthenticated identifiers, malformed records and weak secrets",async()=>{
  await assert.rejects(encryptMobileNote("../x",text,pass),/INVALID_ACCOUNT/);
  await assert.rejects(encryptMobileNote(account,"",pass),/INVALID_NOTE/);
  await assert.rejects(encryptMobileNote(account,"a".repeat(5001),pass),/INVALID_NOTE/);
  await assert.rejects(encryptMobileNote(account,text,"too-short"),/WEAK_PASSPHRASE/);
  const encrypted=await encryptMobileNote(account,text,pass);
  assert.equal(validEncryptedNote({...encrypted,unknown:"extra"}),false);
  assert.equal(validEncryptedNote({...encrypted,accountId:other}),true);
  await assert.rejects(decryptMobileNote({...encrypted,accountId:other},other,pass),/UNLOCK_FAILED/);
  await assert.rejects(decryptMobileNote({...encrypted,expiresAt:encrypted.expiresAt+1000},account,pass),/VAULT_NOT_AVAILABLE/);
});

test("Mobile vault uses unique salt and nonce and does not persist passphrases",async()=>{
  const [a,b]=await Promise.all([encryptMobileNote(account,text,pass),encryptMobileNote(account,text,pass)]);
  assert.notEqual(a.salt,b.salt);
  assert.notEqual(a.iv,b.iv);
  assert.notEqual(a.ciphertext,b.ciphertext);
  const store=readFileSync(new URL("../lib/mobile-offline-store.ts",import.meta.url),"utf8");
  const client=readFileSync(new URL("../app/mobile/private-mobile-notes.tsx",import.meta.url),"utf8");
  assert.match(store,/indexedDB\.open/);
  assert.match(store,/keyPath:"accountId"/);
  assert.match(store,/validEncryptedNote\(value\)/);
  assert.doesNotMatch(store,/localStorage|service_role|password|passphrase/);
  assert.match(client,/setPassphrase\(""\)/);
  assert.match(client,/deleteEncryptedMobileNote\(accountId\)/);
  assert.match(client,/No se sincroniza/);
});
