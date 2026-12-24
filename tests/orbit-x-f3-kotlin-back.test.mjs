import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// This test COMPiles the exact two production Kotlin methods extracted below.
// Only Android dependencies are replaced by deterministic fake classes.
// It is not an Android SDK build and does not run on a real WebView.
const source=readFileSync(new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8');
const start=source.indexOf('    private fun invalidateBackDecision() {');
const end=source.indexOf('    @Deprecated("Usado para Android 12',start);
assert.ok(start>=0&&end>start,'Could not find the native Back method boundaries');
const methods=source.slice(start,end);
assert.ok(methods.includes('private fun navigateBack()'));
assert.ok(methods.includes('browser.evaluateJavascript(closeMenu)'));
assert.ok(methods.includes('backDecisionToken'));

const prefix=[
'class Uri(val raw: String) { companion object { fun parse(value: String) = Uri(value) } }',
'class FakeHandler {',
' val pending = mutableListOf<Runnable>()',
' fun postDelayed(task: Runnable, delayMillis: Long): Boolean {',
'  check(delayMillis == 1500L); pending.add(task); return true',
' }',
' fun removeCallbacks(task: Runnable) { pending.remove(task) }',
' fun expire() { val jobs=pending.toList(); pending.clear(); jobs.forEach { it.run() } }',
'}',
'class FakeBrowser(var url: String?) {',
' val responses = mutableListOf<(String?) -> Unit>()',
' var canGoBackResult = true',
' var goBackCount = 0',
' fun evaluateJavascript(script: String, callback: (String?) -> Unit) {',
'  check(script.contains("navigationReady")); responses.add(callback)',
' }',
' fun canGoBack() = canGoBackResult',
' fun goBack() { goBackCount++ }',
' fun reply(index:Int, result:String?) { responses[index](result) }',
'}',
'class BackHarness {',
' private var backDecisionPending = false',
' private var backDecisionToken = 0L',
' private var backDecisionTimeout: Runnable? = null',
' private val chromeHandler = FakeHandler()',
' private lateinit var browser: FakeBrowser',
' var isFinishing = false',
' var isDestroyed = false',
' var finishCount = 0',
' private fun finish() { finishCount++ }',
' private fun isTrustedOrigin(uri: Uri) = uri.raw.startsWith("https://garciloga.com/")',
' fun connect(url: String = "https://garciloga.com/inicio"): FakeBrowser {',
'  browser = FakeBrowser(url); return browser',
' }',
' fun press() = navigateBack()',
' fun invalidate() = invalidateBackDecision()',
' fun expire() = chromeHandler.expire()',
].join('\n');

const suffix=[
'}',
'fun main() {',
' var passed = 0',
' fun verify(label: String, body: () -> Unit) {',
'  try { body(); passed++; println("PASS " + label) }',
'  catch (e: Throwable) { throw IllegalStateException("FAIL " + label, e) }',
' }',
' verify("uninitialized browser finishes") {',
'  val h=BackHarness(); h.press(); check(h.finishCount==1)',
' }',
' verify("open menu consumes Back") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); b.reply(0,"true")',
'  check(b.goBackCount==0 && h.finishCount==0)',
' }',
' verify("closed menu navigates") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); b.reply(0,"false")',
'  check(b.goBackCount==1)',
' }',
' verify("duplicate Back coalesces") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); h.press(); h.press()',
'  check(b.responses.size==1)',
' }',
' verify("timeout frees Back without navigating") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); h.expire()',
'  check(b.goBackCount==0); h.press(); check(b.responses.size==2)',
' }',
' verify("late callback is ignored") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); h.expire(); h.press()',
'  b.reply(0,"false"); check(b.goBackCount==0)',
'  b.reply(1,"false"); check(b.goBackCount==1)',
' }',
' verify("navigation invalidates old callback") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); h.invalidate()',
'  b.reply(0,"false"); check(b.goBackCount==0); h.press()',
'  check(b.responses.size==2)',
' }',
' verify("URL change prevents stale history navigation") {',
'  val h=BackHarness(); val b=h.connect(); h.press()',
'  b.url="https://garciloga.com/profile"; b.reply(0,"false")',
'  check(b.goBackCount==0)',
' }',
' verify("untrusted origin never runs page JavaScript") {',
'  val h=BackHarness(); val b=h.connect("https://untrusted.test/")',
'  h.press(); check(b.responses.isEmpty() && b.goBackCount==1)',
' }',
' verify("empty history finishes") {',
'  val h=BackHarness(); val b=h.connect(); b.canGoBackResult=false',
'  h.press(); b.reply(0,"false"); check(h.finishCount==1)',
' }',
' verify("closing activity ignores late callback") {',
'  val h=BackHarness(); val b=h.connect(); h.press(); h.isFinishing=true',
'  b.reply(0,"false"); check(b.goBackCount==0)',
' }',
' verify("destroyed activity ignores new Back callback") {',
'  val h=BackHarness(); val b=h.connect(); h.isDestroyed=true; h.press()',
'  check(b.responses.isEmpty() && b.goBackCount==0 && h.finishCount==0)',
' }',
' println("KOTLIN_BACK_PASS="+passed)',
'}'
].join('\n');

const kotlin=prefix+'\n'+methods+'\n'+suffix+'\n';

test('F3: compile actual Android Back methods and run 12 state-machine scenarios',t=>{
 const version=spawnSync('kotlinc',['-version'],{encoding:'utf8',timeout:60000});
 if(version.error?.code==='ENOENT'){t.skip('BLOCKED: kotlinc is not installed');return}
 assert.equal(version.status,0,'Kotlin compiler not available: '+version.stderr);
 const java=spawnSync('java',['-version'],{encoding:'utf8',timeout:60000});
 if(java.error?.code==='ENOENT'){t.skip('BLOCKED: Java runtime is not installed');return}
 assert.equal(java.status,0,java.stderr);
 const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-kotlin-'));
 try {
  const input=join(dir,'BackSmoke.kt'),output=join(dir,'BackSmoke.jar');
  writeFileSync(input,kotlin);
  const compiled=spawnSync('kotlinc',[input,'-include-runtime','-d',output],{
   encoding:'utf8',timeout:110000,maxBuffer:2*1024*1024
  });
  assert.equal(compiled.status,0,'Kotlin compile error: '+compiled.stderr);
  const run=spawnSync('java',['-jar',output],{
   encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024
  });
  assert.equal(run.status,0,'Kotlin Back failed: '+run.stderr+'\n'+run.stdout);
  assert.match(run.stdout,/KOTLIN_BACK_PASS=12/);
  assert.equal((run.stdout.match(/^PASS /gm)??[]).length,12);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
