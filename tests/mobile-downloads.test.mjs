import test from 'node:test';
import assert from 'node:assert/strict';
import {getAndroidApkRelease} from '../lib/mobile-downloads.mjs';
const sha='a'.repeat(64);
const release={GARCILOGA_ANDROID_APK_PUBLISHED:'1',GARCILOGA_ANDROID_APK_VERSION:'1.2.0',GARCILOGA_ANDROID_APK_SHA256:sha,GARCILOGA_ANDROID_APK_URL:'https://downloads.example.com/garciloga-1.2.0.apk',GARCILOGA_ANDROID_APK_SIZE_BYTES:'2569108',GARCILOGA_ANDROID_APK_RELEASED_AT:'2026-10-23',GARCILOGA_ANDROID_APK_CHANNEL:'release',GARCILOGA_ANDROID_APK_SIGNING:'release'};
test('Android distribution defaults closed',()=>{ assert.equal(getAndroidApkRelease({}),null);assert.equal(getAndroidApkRelease({GARCILOGA_ANDROID_APK_PUBLISHED:'1'}),null);});
test('Rejects insecure and non-APK destinations',()=>{for(const u of ['http://example.com/a.apk','https://user:pass@example.com/a.apk','https://example.com/a.apk#anchor','https://example.com/login']){assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_URL:u}),null);}});
test('Accepts HTTPS release with complete distribution metadata',()=>{assert.deepEqual(getAndroidApkRelease(release),{url:release.GARCILOGA_ANDROID_APK_URL,version:'1.2.0',sha256:sha,sizeBytes:2569108,releasedAt:'2026-10-23',channel:'release',signing:'release'});});
test('Never presents an Android debug build as a commercial release',()=>{
  assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_SIGNING:'debug'}),null);
  assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_SIGNING:'debug',GARCILOGA_ANDROID_APK_CHANNEL:'beta'}).channel,'beta');
});
test('Missing and invalid size, date, channel or signing keep download disabled',()=>{
  for(const field of ['SIZE_BYTES','RELEASED_AT','CHANNEL','SIGNING'])assert.equal(getAndroidApkRelease({...release,['GARCILOGA_ANDROID_APK_'+field]:undefined}),null);
  for(const value of ['0','-1','1.5','NaN','9007199254740992'])assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_SIZE_BYTES:value}),null);
  for(const value of ['2026-02-30','2026-13-01','2026-10-23T00:00:00Z'])assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_RELEASED_AT:value}),null);
  assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_CHANNEL:'commercial'}),null);
  assert.equal(getAndroidApkRelease({...release,GARCILOGA_ANDROID_APK_SIGNING:'unknown'}),null);
});
