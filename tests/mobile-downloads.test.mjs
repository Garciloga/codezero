import test from 'node:test';
import assert from 'node:assert/strict';
import {getAndroidApkRelease} from '../lib/mobile-downloads.mjs';
const sha='a'.repeat(64);
test('Quarantined debug release cannot be enabled by defaults or environment flags',()=>{assert.equal(getAndroidApkRelease({}),null);assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'0'}),null);assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1'}),null);});
test('Rejects insecure and incomplete APK releases',()=>{for(const u of ['http://example.com/a.apk','https://user:pass@example.com/a.apk','https://example.com/a.apk#anchor']){assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1',GARCILOGA_ANDROID_APK_VERSION:'1.2.0',GARCILOGA_ANDROID_APK_SHA256:sha,GARCILOGA_ANDROID_APK_URL:u}),null);}});
test('HTTPS metadata cannot approve a replacement APK',()=>{const p=getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1',GARCILOGA_ANDROID_APK_VERSION:'1.2.0',GARCILOGA_ANDROID_APK_SHA256:sha,GARCILOGA_ANDROID_APK_URL:'https://downloads.example.com/garciloga-1.2.0.apk'});assert.equal(p,null);});

