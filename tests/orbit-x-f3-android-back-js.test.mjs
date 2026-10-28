import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Execute the JavaScript sent by MainActivity.evaluateJavascript, reconstructed
// from the actual Kotlin string literals; do not duplicate its logic in tests.
const native=readFileSync(
 new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8'
);
const begin=native.indexOf('val closeMenu = ');
const end=native.indexOf('browser.evaluateJavascript(closeMenu)',begin);
assert.ok(begin>=0&&end>begin,'Android Back JavaScript must be present');
const kotlin=native.slice(begin,end);
const segments=[...kotlin.matchAll(/"((?:[^"\\]|\\.)*)"/g)];
assert.ok(segments.length>=5,'Unexpected Android JavaScript construction');
const closeMenu=segments.map(item=>JSON.parse('"'+item[1]+'"')).join('');
assert.ok(closeMenu.startsWith('(function() {'));
assert.ok(closeMenu.endsWith('})()'));

function simulate({width=390,hasMenu=true,ready=true,hasSummary=true,focus}={}){
 let calls=0;
 const trigger={focus(...args){calls++;focus?.(...args)}};
 const menu=hasMenu?{open:true,dataset:{navigationReady:ready?'true':undefined},querySelector:selector=>
  selector==='summary'&&hasSummary?trigger:null}:null;
 const document={querySelector:selector=>
  selector==='details.vivo-mobile-navigation[open]'?menu:null};
 const result=runInNewContext(closeMenu,{window:{innerWidth:width},document},
  {timeout:1000});
 return {result,menu,focusCalls:calls};
}

test('F3 Android Back JS: mobile menu closes before WebView history changes',()=>{
 const actual=simulate();
 assert.equal(actual.result,true);
 assert.equal(actual.menu.open,false);
 assert.equal(actual.focusCalls,1);
});

test('F3 Android Back JS: desktop disclosure is not dismissed',()=>{
 const actual=simulate({width:1280});
 assert.equal(actual.result,false);
 assert.equal(actual.menu.open,true);
 assert.equal(actual.focusCalls,0);
});

test('F3 Android Back JS: invisible SSR-open menu does not consume Android Back',()=>{
 const actual=simulate({ready:false});
 assert.equal(actual.result,false);
 assert.equal(actual.menu.open,true);
 assert.equal(actual.focusCalls,0);
});

test('F3 Android Back JS: no menu returns false for native history fallback',()=>{
 const actual=simulate({hasMenu:false});
 assert.equal(actual.result,false);
 assert.equal(actual.focusCalls,0);
});

test('F3 Android Back JS: legacy focus API falls back to parameterless focus',()=>{
 const options=[];
 const actual=simulate({focus:option=>{
  options.push(option);
  if(option)throw new TypeError('FocusOptions unsupported');
 }});
 assert.equal(actual.result,true);
 assert.equal(actual.menu.open,false);
 assert.equal(actual.focusCalls,2);
 assert.deepEqual(JSON.parse(JSON.stringify(options)),[{preventScroll:true},null]);
});

test('F3 Android Back JS: a rejected fallback never triggers unwanted history Back',()=>{
 const actual=simulate({focus:()=>{throw new Error('focus blocked')}});
 assert.equal(actual.result,true);
 assert.equal(actual.menu.open,false);
 assert.equal(actual.focusCalls,2);
});

test('F3 Android Back JS: missing menu summary does not prevent closing',()=>{
 const actual=simulate({hasSummary:false});
 assert.equal(actual.result,true);
 assert.equal(actual.menu.open,false);
 assert.equal(actual.focusCalls,0);
});

test('F3 Android Back JS: trusted origin is required before evaluating page JavaScript',()=>{
 const method=native.slice(native.indexOf('private fun navigateBack()'),
  native.indexOf('@Deprecated("Usado para Android 12',native.indexOf('private fun navigateBack()')));
 assert.ok(method.indexOf('isTrustedOrigin(Uri.parse(currentUrl))')>=0);
 assert.ok(method.indexOf('isTrustedOrigin(Uri.parse(currentUrl))')<
   method.indexOf('browser.evaluateJavascript(closeMenu)'));
 assert.match(method,/if \(token != backDecisionToken\) return@evaluateJavascript/);
 assert.match(method,/if \(browser\.url != currentUrl\) return@evaluateJavascript/);
 assert.doesNotMatch(native,/addJavascriptInterface\s*\(/);
});
