import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {APPROVED_ANDROID_RELEASE,PREVIOUS_APPROVED_ANDROID_RELEASE,APPROVED_ANDROID_ARTIFACTS} from '../lib/android-approved-release.mjs';
test('Official and prior downloads retain exactly the owner-authorized APK bytes',()=>{
 for(const artifact of APPROVED_ANDROID_ARTIFACTS){
  const path=new URL(artifact.url).pathname;
  const bytes=readFileSync(new URL('../public'+path,import.meta.url));
  assert.equal(bytes.length,artifact.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),artifact.sha256);
  assert.equal(bytes.subarray(0,2).toString(),'PK');
 }
 assert.equal(APPROVED_ANDROID_RELEASE.version,'1.3.0');
 assert.equal(PREVIOUS_APPROVED_ANDROID_RELEASE.sha256,'04a93ff636f8d2baed2d36214f1fe6a27fcc151f217734541676c652ac812d22');
 assert.notEqual(APPROVED_ANDROID_ARTIFACTS[0].certificateSha256,APPROVED_ANDROID_ARTIFACTS[1].certificateSha256);
});
