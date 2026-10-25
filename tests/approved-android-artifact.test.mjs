import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {APPROVED_ANDROID_RELEASE} from '../lib/android-approved-release.mjs';
test('Published APK matches the original approved artifact',()=>{
 const bytes=readFileSync(new URL('../public/downloads/garciloga-1.2.0.apk',import.meta.url));
 assert.equal(bytes.length,2569108);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),APPROVED_ANDROID_RELEASE.sha256);
 assert.equal(bytes.subarray(0,2).toString(),'PK');
});
