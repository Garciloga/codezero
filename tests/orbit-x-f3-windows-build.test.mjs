import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ps=readFileSync(new URL('../scripts/build-orbit-android.ps1',import.meta.url),'utf8');
const gradle=readFileSync(new URL('../mobile/android/app/build.gradle.kts',import.meta.url),'utf8');

test('F3 Windows build: only review-flagged debug tests and assemble are called',()=>{
 assert.match(ps,/'-PgarcilogaReview=true'/);
 assert.match(ps,/':app:testDebugUnitTest', ':app:assembleDebug'/);
 assert.doesNotMatch(ps,/:app:assembleRelease|:app:publish|:app:bundleRelease|upload-artifact|vercel --prod/);
});

test('F3 Windows build: requires Android platform and aapt build tools 36',()=>{
 assert.match(ps,/platforms\\android-36/);
 assert.match(ps,/build-tools\\36\.0\.0\\aapt\.exe/);
 assert.match(ps,/ANDROID_HOME/);
 assert.match(ps,/ANDROID_SDK_ROOT/);
});

test('F3 Windows build: only trusted Gradle 8.13 is allowed',()=>{
 assert.match(ps,/81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f/);
 assert.match(ps,/Get-FileHash -LiteralPath \$jar -Algorithm SHA256/);
 assert.match(ps,/Gradle 8\\\.13/);
 assert.match(ps,/GradleWrapperMain/);
});

test('F3 Windows build: parses an APK and checks real bytecode and manifest',()=>{
 assert.match(ps,/System\.IO\.Compression\.FileSystem/);
 assert.match(ps,/ZipFile\]::OpenRead/);
 assert.match(ps,/GetEntry\('AndroidManifest\.xml'\)/);
 assert.match(ps,/GetEntry\('classes\.dex'\)/);
 assert.match(ps,/\$archive\.Dispose\(\)/);
});

test('F3 Windows build: rejects wrong package, version and non-debug artifacts',()=>{
 assert.match(ps,/com\.garciloga\.android\.review/);
 assert.match(ps,/1\.3\.0-review-orbit-f3/);
 assert.match(ps,/versionCode='11'/);
 assert.match(ps,/application-debuggable/);
 assert.match(ps,/aapt dump badging/);
 assert.match(ps,/Fail-Build 'Package ID or version differs/);
});

test('F3 Windows build: leaves production config unchanged and uses QA URL pin',()=>{
 assert.match(gradle,/applicationId = "com\.garciloga\.android"/);
 assert.match(gradle,/applicationId = "com\.garciloga\.android\.review"/);
 assert.match(gradle,/require\(reviewUrl == "https:\/\/garciloga-w2-qa-mobile-20261018-codezerov1\.vercel\.app"\)/);
 assert.doesNotMatch(ps,/signingConfig|keyStore|:app:publish|upload-artifact|vercel deploy/i);
});

test('F3 Windows build: changes directory temporarily and reports BLOCKED on failure',()=>{
 assert.match(ps,/Push-Location -LiteralPath \$androidDir/);
 assert.match(ps,/finally \{ Pop-Location \}/);
 assert.match(ps,/function Fail-Build/);
 assert.match(ps,/Write-Output "PASS: \$apk"/);
 assert.match(ps,/APK SHA-256: \$apkSha256/);
});
