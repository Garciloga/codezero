import test from 'node:test';
import assert from 'node:assert/strict';
import {getAndroidApkRelease} from '../lib/mobile-downloads.mjs';
const sha='a'.repeat(64);
test('Approved Android release is default; pause and incomplete override fail closed',()=>{assert.equal(getAndroidApkRelease({}).version,'1.3.0');assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'0'}),null);assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1'}),null);});
test('Rejects insecure and incomplete APK releases',()=>{for(const u of ['http://example.com/a.apk','https://user:pass@example.com/a.apk','https://example.com/a.apk#anchor']){assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1',GARCILOGA_ANDROID_APK_VERSION:'1.2.0',GARCILOGA_ANDROID_APK_SHA256:sha,GARCILOGA_ANDROID_APK_URL:u}),null);}});
test('Accepts only HTTPS release with approved metadata',()=>{const p=getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1',GARCILOGA_ANDROID_APK_VERSION:'1.2.0',GARCILOGA_ANDROID_APK_SHA256:sha,GARCILOGA_ANDROID_APK_URL:'https://downloads.example.com/garciloga-1.2.0.apk'});assert.deepEqual(p,{url:'https://downloads.example.com/garciloga-1.2.0.apk',version:'1.2.0',sha256:sha});});

