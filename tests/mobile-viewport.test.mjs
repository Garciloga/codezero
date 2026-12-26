import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';
import {mobileViewportState} from '../lib/mobile-viewport.ts';
import {mobileBuildReadiness} from '../scripts/mobile-build-readiness.mjs';
const normal={layoutHeight:800,visibleHeight:800,offsetTop:0,scale:1,baselineHeight:800,editing:false};
test('keyboard geometry distinguishes typing from browser chrome, hardware keyboard and non-editable focus',()=>{
 assert.equal(mobileViewportState({...normal,editing:true}).keyboard,false);
 assert.equal(mobileViewportState({...normal,visibleHeight:740,editing:true}).keyboard,false);
 assert.equal(mobileViewportState({...normal,visibleHeight:450,editing:false}).keyboard,false);
 assert.equal(mobileViewportState({...normal,visibleHeight:450,editing:true}).keyboard,true);
});
test('old WebView resize retains pre-keyboard baseline while modern visual viewport reports visible bounds',()=>{
 assert.deepEqual(mobileViewportState({...normal,layoutHeight:450,visibleHeight:450,editing:true}),{height:450,top:0,keyboard:true});
 assert.deepEqual(mobileViewportState({...normal,visibleHeight:450,offsetTop:90,editing:true}),{height:450,top:90,keyboard:true});
 assert.equal(mobileViewportState({...normal,layoutHeight:390,visibleHeight:390,baselineHeight:390,editing:true}).keyboard,false);
});
test('pinch zoom and malformed geometry never become a keyboard signal',()=>{
 assert.equal(mobileViewportState({...normal,visibleHeight:400,scale:2,editing:true}),null);
 for(const change of [{visibleHeight:0},{scale:0},{layoutHeight:NaN},{offsetTop:Infinity}])assert.equal(mobileViewportState({...normal,...change}),null);
});
test('readiness is blocked with missing tools and never claims compilation from a PATH entry',()=>{
 const result=mobileBuildReadiness({root:'/repo',platform:'linux',env:{PATH:'/bin'},exists:()=>false});assert.equal(result.android.state,'blocked');assert.equal(result.android.missing.length,3);assert.ok(result.ios.missing.includes('macOS'));assert.equal(result.ios.state,'blocked');assert.ok(result.scope.includes('no compilation'));
});
test('readiness detects configured native prerequisites but keeps signing and physical acceptance separate',()=>{
 const files=new Set(['/bin/java','/bin/adb','/bin/xcodebuild','/bin/xcodegen','/bin/xcrun','/bin/python3','/repo/mobile/android/gradle/wrapper/gradle-wrapper.jar','/sdk/platforms/android-36/android.jar','/sdk/build-tools'].map(p=>path.normalize(p)));
 const result=mobileBuildReadiness({root:'/repo',platform:'darwin',env:{PATH:'/bin',ANDROID_SDK_ROOT:'/sdk'},exists:p=>files.has(path.normalize(p))});assert.equal(result.android.state,'prerequisites-detected');assert.equal(result.ios.state,'prerequisites-detected');assert.ok(result.ios.signing.includes('Not inspected'));assert.ok(result.android.physicalDevice.includes('not verified'));
});
