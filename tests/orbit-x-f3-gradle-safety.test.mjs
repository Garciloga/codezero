import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const buildScript=readFileSync(new URL('../scripts/build-orbit-android.sh',import.meta.url),'utf8');
const gradlew=readFileSync(new URL('../mobile/android/gradlew',import.meta.url),'utf8');

// Small synthetic ZIP: not an Android APK. This only exercises archive and
// package-name gates with a separately mocked, SDK-scoped aapt executable.
const ZIP_FIXTURE='UEsDBBQAAAAAACC0XF1saxBhDgAAAA4AAAATAAAAQW5kcm9pZE1hbmlmZXN0LnhtbHN5bnRoZXRpYy1vbmx5UEsBAhQDFAAAAAAAILRcXWxrEGEOAAAADgAAABMAAAAAAAAAAAAAAIABAAAAAEFuZHJvaWRNYW5pZmVzdC54bWxQSwUGAAAAAAEAAQBBAAAAPwAAAAAA';
function fakeAapt(sdk,packageName='com.garciloga.android.review'){
 const bin=join(sdk,'build-tools','36.0.0');mkdirSync(bin,{recursive:true});
 writeFileSync(join(bin,'aapt'),
   "#!/bin/sh\ncat <<'EOF'\npackage: name='"+packageName+"' versionCode='11' versionName='1.3.0-review-orbit-f3'\napplication-debuggable\nEOF\n",
   {mode:0o755});
}
function fakeGradle(root,apkContent){
 const bin=join(root,'bin');mkdirSync(bin,{recursive:true});
 const args=join(root,'actual-args');
 const fixture=join(root,'fixture.apk');writeFileSync(fixture,apkContent);
 writeFileSync(join(bin,'gradle'),
  '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "Gradle 8.13"; exit 0; fi\n'+
  'printf "%s\\n" "$@" > "'+args+'"\n'+
  'mkdir -p app/build/outputs/apk/debug\n'+
  'cp "'+fixture+'" app/build/outputs/apk/debug/app-debug.apk\n',
  {mode:0o755});
 return {bin,args};
}


function scenario(callback) {
 const root=mkdtempSync(join(tmpdir(),'garciloga-f3-gradle-'));
 const scriptDir=join(root,'scripts'),android=join(root,'mobile','android');
 mkdirSync(scriptDir,{recursive:true});mkdirSync(android,{recursive:true});
 writeFileSync(join(scriptDir,'build-orbit-android.sh'),buildScript);
 const sdk=join(root,'sdk');mkdirSync(join(sdk,'platforms','android-36'),{recursive:true});
 const call=(extra={})=>spawnSync('bash',[join(scriptDir,'build-orbit-android.sh')],{
   encoding:'utf8',timeout:4000,env:{...process.env,ANDROID_HOME:sdk,ANDROID_SDK_ROOT:'',...extra}
 });
 try { callback({root,android,sdk,call});}
 finally {rmSync(root,{recursive:true,force:true});}
}

test('F3 Gradle: build script parses before running any tool',()=>{
 const parsed=spawnSync('bash',['-n'],{input:buildScript,encoding:'utf8',timeout:2000});
 assert.equal(parsed.status,0,parsed.stderr);
});

test('F3 Gradle: expected wrapper SHA is the exact pinned value in gradlew',()=>{
 const expected=buildScript.match(/expected_wrapper_sha='([0-9a-f]{64})'/)?.[1];
 assert.ok(expected);
 assert.ok(gradlew.includes(expected),'Build and wrapper must pin the same official JAR');
});

test('F3 Gradle: missing SDK is a hard block',()=>{
 scenario(({call})=>{
  const result=call({ANDROID_HOME:'',ANDROID_SDK_ROOT:''});
  assert.equal(result.status,2);
  assert.match(result.stderr,/BLOCKED: Android SDK platform 36/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: an invalid wrapper JAR fails before executing a build',()=>{
 scenario(({root,android,call})=>{
  const wrapper=join(android,'gradle','wrapper');mkdirSync(wrapper,{recursive:true});
  writeFileSync(join(wrapper,'gradle-wrapper.jar'),'not-the-official-wrapper');
  const touched=join(root,'gradle-was-executed');
  writeFileSync(join(android,'gradlew'),'#!/bin/sh\ntouch "'+touched+'"\n');
  const result=call();
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/BLOCKED: Gradle Wrapper JAR checksum/);
  assert.equal(existsSync(touched),false);
 });
});

test('F3 Gradle: a non-8.13 system Gradle cannot build Android',()=>{
 scenario(({root,call})=>{
  const bin=join(root,'bin');mkdirSync(bin);
  writeFileSync(join(bin,'gradle'),'#!/bin/sh\necho "Gradle 8.12"\n',{mode:0o755});
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/BLOCKED: installed Gradle must be 8.13/);
 });
});

test('F3 Gradle: a successful fake command without an APK is still BLOCKED',()=>{
 scenario(({root,call})=>{
  const bin=join(root,'bin');mkdirSync(bin);
  writeFileSync(join(bin,'gradle'),
   '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "Gradle 8.13"; exit 0; fi\nexit 0\n',{mode:0o755});
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/BLOCKED: debug APK is missing or empty/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: valid synthetic archive with expected mocked QA package passes gates',()=>{
 scenario(({root,android,sdk,call})=>{
  fakeAapt(sdk);
  const {bin,args}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,0,result.stderr);
  const received=readFileSync(args,'utf8');
  assert.match(received,/-PgarcilogaReview=true/);
  assert.match(received,/:app:testDebugUnitTest/);
  assert.match(received,/:app:assembleDebug/);
  assert.doesNotMatch(received,/:app:assembleRelease|:app:publish/);
  assert.match(result.stdout,/Candidate:/);
  assert.ok(existsSync(join(android,'app/build/outputs/apk/debug/app-debug.apk')));
 });
});

test('F3 Gradle: a nonempty but invalid APK archive is BLOCKED',()=>{
 scenario(({root,sdk,call})=>{
  fakeAapt(sdk);
  const {bin}=fakeGradle(root,Buffer.from('not-a-zip'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/not a readable ZIP archive/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: a valid ZIP with the wrong mocked package is BLOCKED',()=>{
 scenario(({root,sdk,call})=>{
  fakeAapt(sdk,'com.example.unrelated');
  const {bin}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/APK package\/version does not match/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: no SDK aapt is BLOCKED even if a ZIP exists',()=>{
 scenario(({root,call})=>{
  const {bin}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/build-tools 36\.0\.0\/aapt is required/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: a nonempty Android path without API 36 is BLOCKED',()=>{
 scenario(({root,call})=>{
  const incomplete=join(root,'sdk-incomplete');mkdirSync(incomplete);
  const result=call({ANDROID_HOME:incomplete});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/Android SDK platform 36 is required/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: wrong Orbit X QA version is BLOCKED before announcing APK',()=>{
 scenario(({root,sdk,call})=>{
  fakeAapt(sdk);
  const aapt=join(sdk,'build-tools','36.0.0','aapt');
  const body=readFileSync(aapt,'utf8').replace("versionName='1.3.0-review-orbit-f3'","versionName='1.2.0-review-orbit-f3'");
  writeFileSync(aapt,body,{mode:0o755});
  const {bin}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/package\/version does not match/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: non-debuggable artifact cannot be labeled a review candidate',()=>{
 scenario(({root,sdk,call})=>{
  fakeAapt(sdk);
  const aapt=join(sdk,'build-tools','36.0.0','aapt');
  const body=readFileSync(aapt,'utf8').replace("application-debuggable\n","");
  writeFileSync(aapt,body,{mode:0o755});
  const {bin}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/not marked debuggable/);
  assert.doesNotMatch(result.stdout,/Candidate/);
 });
});

test('F3 Gradle: old build-tools cannot impersonate SDK 36 validation',()=>{
 scenario(({root,sdk,call})=>{
  const old=join(sdk,'build-tools','35.0.0');mkdirSync(old,{recursive:true});
  writeFileSync(join(old,'aapt'),"#!/bin/sh\\necho fake\\n",{mode:0o755});
  const {bin}=fakeGradle(root,Buffer.from(ZIP_FIXTURE,'base64'));
  const result=call({PATH:bin+':'+process.env.PATH});
  assert.equal(result.status,2,result.stderr);
  assert.match(result.stderr,/build-tools 36\.0\.0\/aapt is required/);
 });
});
