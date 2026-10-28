import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {APPROVED_ANDROID_RELEASE} from '../lib/android-approved-release.mjs';
test('Historical APK stays intact in quarantine and cannot be served as a public download',()=>{
 const bytes=readFileSync(new URL('../mobile/artifacts/quarantine/garciloga-1.2.0.apk',import.meta.url));
 assert.equal(bytes.length,2569108);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),APPROVED_ANDROID_RELEASE.sha256);
 assert.equal(bytes.subarray(0,2).toString(),'PK');
 assert.equal(APPROVED_ANDROID_RELEASE.distributable,false);
 assert.equal(existsSync(new URL('../public/downloads/garciloga-1.2.0.apk',import.meta.url)),false);
});
