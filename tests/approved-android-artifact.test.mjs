import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {APPROVED_ANDROID_RELEASE,PREVIOUS_APPROVED_ANDROID_RELEASE,APPROVED_ANDROID_ARTIFACTS} from '../lib/android-approved-release.mjs';
test('Historical APKs retain original bytes in quarantine and neither debug artifact is publicly distributed',()=>{
 for(const artifact of APPROVED_ANDROID_ARTIFACTS){
  const name=new URL(artifact.url).pathname.split('/').at(-1);
  const bytes=readFileSync(new URL('../mobile/artifacts/quarantine/'+name,import.meta.url));
  assert.equal(bytes.length,artifact.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),artifact.sha256);
  assert.equal(bytes.subarray(0,2).toString(),'PK');
  assert.equal(artifact.distributable,false);
  assert.equal(artifact.buildType,'debug');
  assert.equal(existsSync(new URL('../public/downloads/'+name,import.meta.url)),false);
 }
 assert.equal(APPROVED_ANDROID_RELEASE.version,'1.3.0');
 assert.equal(PREVIOUS_APPROVED_ANDROID_RELEASE.sha256,'04a93ff636f8d2baed2d36214f1fe6a27fcc151f217734541676c652ac812d22');
 assert.notEqual(APPROVED_ANDROID_ARTIFACTS[0].certificateSha256,APPROVED_ANDROID_ARTIFACTS[1].certificateSha256);
});
