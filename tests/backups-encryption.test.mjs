import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {encryptFile,decryptFile,sha256File} from '../scripts/backups/encryption.mjs';

const password='sample-unique-test-encryption-key-not-a-real-secret-001';
test('encrypted backup decrypts byte-for-byte and has an authenticated ciphertext SHA',async()=>{
 const base=await mkdtemp(join(tmpdir(),'garciloga-aes-test-'));
 try{
  const original=join(base,'original.dump'),encrypted=join(base,'encrypted.bin'),restore=join(base,'restored.dump');
  const content=Buffer.concat([Buffer.from('sensitive mock backup: no customer data'),Buffer.alloc(4096,0xaa)]);
  await writeFile(original,content);
  const encSha=await encryptFile(original,encrypted,password);
  assert.equal(encSha,await sha256File(encrypted));
  assert.notDeepEqual(await readFile(encrypted),content);
  const originalSha=await sha256File(original);
  assert.equal(await decryptFile(encrypted,restore,password),originalSha);
  assert.deepEqual(await readFile(restore),content);
 }finally{await rm(base,{recursive:true,force:true});}
});
test('rejects wrong keys and detects tampered bytes',async()=>{
 const base=await mkdtemp(join(tmpdir(),'garciloga-aes-tamper-'));
 try{
  const original=join(base,'original'),enc=join(base,'enc'),attempt=join(base,'attempt');
  await writeFile(original,'mock');
  await encryptFile(original,enc,password);
  await assert.rejects(decryptFile(enc,attempt,'incorrect-encryption-key-long-enough'));
  await rm(attempt,{force:true});
  const file=await open(enc,'r+');
  try{const byte=Buffer.alloc(1);await file.read(byte,0,1,30);byte[0]^=0xff;await file.write(byte,0,1,30);}finally{await file.close();}
  await assert.rejects(decryptFile(enc,attempt,password));
 }finally{await rm(base,{recursive:true,force:true});}
});
test('fail-closed backups require explicit production allowlist and completion marker',()=>{
 const source=readFileSync(new URL('../scripts/backups/offsite.mjs',import.meta.url),'utf8');
 assert.match(source,/BACKUP_ALLOW_PRODUCTION/);
 assert.match(source,/kwfzhpapvpdatdfwhouf/);
 assert.match(source,/complete\.json/);
 assert.match(source,/status:'COMPLETE'/);
 assert.match(source,/NO_COMPLETE_MARKER/);
 assert.match(source,/access:'private'/);
});
