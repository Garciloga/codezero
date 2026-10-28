import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const gradle=readFileSync(new URL('../mobile/android/app/build.gradle.kts',import.meta.url),'utf8');
const native=readFileSync(new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8');

test('F3 Android review identity stays separate from the official application',()=>{
 assert.match(gradle,/applicationId = "com\.garciloga\.android"/);
 assert.match(gradle,/val reviewBuild = providers\.gradleProperty\("garcilogaReview"\)\.orNull == "true"/);
 assert.match(gradle,/if \(reviewBuild\)\s*\{/);
 assert.match(gradle,/applicationId = "com\.garciloga\.android\.review"/);
 assert.match(gradle,/versionNameSuffix = "-review-orbit-f3"/);
 assert.match(gradle,/Garciloga Orbit X F3/);
});

test('F3 review remains pinned to the explicit QA URL and not production',()=>{
 const match=gradle.match(/val reviewUrl = .*orElse\("(https:\/\/[^"]+)"\)/);
 assert.ok(match);
 assert.match(match[1],/garciloga-w2-qa-mobile-20261018-codezerov1\.vercel\.app/);
 assert.ok(gradle.includes('require(reviewUrl == "'+match[1]+'")'));
 assert.match(gradle,/buildConfigField\("String", "APP_URL",/);
});

test('F3 preview and review cannot be enabled together',()=>{
 assert.match(gradle,/require\(!\(productionPreview && reviewBuild\)\)/);
 assert.match(gradle,/applicationId = "com\.garciloga\.android\.preview"/);
 assert.doesNotMatch(gradle,/signingConfigs\.create|signingConfig = signingConfigs/);
});

test('F3 release remains unmodified; native Back is limited to trusted pages',()=>{
 assert.match(gradle,/versionName = "1\.3\.0"/);
 assert.match(gradle,/getByName\("release"\)\s*\{/);
 assert.match(native,/isTrustedOrigin\(Uri\.parse\(currentUrl\)\)/);
 assert.doesNotMatch(native,/addJavascriptInterface\s*\(/);
});
