import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// Extract/compile production methods, not a manually reimplemented state machine.
// Only Android SDK surfaces are substituted by deterministic JVM stubs.
const source=readFileSync(new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8');
const begin=source.indexOf('    private fun invalidateChromeQuery() {');
const end=source.indexOf('    private fun applyPageTheme(',begin);
assert.ok(begin>=0&&end>begin,'Chrome query methods missing from MainActivity');
const actual=source.slice(begin,end);
assert.match(actual,/private fun syncChromeWithPage/);
assert.match(actual,/browser\.url != url/);
assert.match(actual,/token != chromeQueryToken/);

const prefix=[
'class Uri(val value: String) { companion object { fun parse(s:String)=Uri(s) } }',
'object Build { object VERSION { var SDK_INT=35 } }',
'class WebView(var url:String?) {',
' val callbacks=mutableListOf<(String?) -> Unit>()',
' fun evaluateJavascript(script:String,callback:(String?) -> Unit){',
'  check(script.contains("data-appearance")); callbacks.add(callback)',
' }',
' fun respond(index:Int,value:String?){callbacks[index](value)}',
'}',
'class Harness {',
' var isFinishing=false',
' var isDestroyed=false',
' var systemNight=false',
' private var chromeQueryToken=0L',
' private var chromePollingActive=true',
' private lateinit var browser:WebView',
' val applied=mutableListOf<Pair<Boolean,Boolean>>()',
' fun connect(url:String="https://garciloga.test/dashboard"):WebView {',
'  browser=WebView(url); return browser',
' }',
' fun sample(view:WebView,url:String)=syncChromeWithPage(view,url)',
' fun invalidate()=invalidateChromeQuery()',
' fun pause(){chromePollingActive=false;invalidateChromeQuery()}',
' fun resume(){chromePollingActive=true}',
' private fun isTrustedOrigin(uri:Uri)=uri.value.startsWith("https://garciloga.test/")',
' private fun applyPageTheme(dark:Boolean,onDarkHeader:Boolean=false){',
'  applied.add(Pair(dark,onDarkHeader))',
' }',
].join('\n');

const suffix=[
'}',
'fun main(){',
' var count=0',
' fun verify(label:String,body:()->Unit){',
'  try{body();count++;println("PASS "+label)}',
'  catch(e:Throwable){throw IllegalStateException("FAIL "+label,e)}',
' }',
' verify("trusted dark private page"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  w.respond(0,"\\"dark|private\\"")',
'  check(h.applied==listOf(Pair(true,true)))',
' }',
' verify("light public page"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  w.respond(0,"\\"light|public\\"")',
'  check(h.applied==listOf(Pair(false,false)))',
' }',
' verify("out of order JS responses ignore older sample"){',
'  val h=Harness();val w=h.connect()',
'  h.sample(w,w.url!!);h.sample(w,w.url!!)',
'  w.respond(1,"\\"light|public\\"")',
'  w.respond(0,"\\"dark|private\\"")',
'  check(h.applied==listOf(Pair(false,false)))',
' }',
' verify("navigation invalidates in-flight sample"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  h.invalidate();w.respond(0,"\\"dark|private\\"")',
'  check(h.applied.isEmpty())',
' }',
' verify("URL mismatch ignores response"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  w.url="https://garciloga.test/another";w.respond(0,"\\"dark|private\\"")',
'  check(h.applied.isEmpty())',
' }',
' verify("untrusted external URL never invokes JS"){',
'  val h=Harness();val w=h.connect("https://outside.test/")',
'  h.sample(w,w.url!!);check(w.callbacks.isEmpty())',
' }',
' verify("destroyed activity blocks late response"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  h.isDestroyed=true;w.respond(0,"\\"dark|private\\"")',
'  check(h.applied.isEmpty())',
' }',
' verify("finishing activity blocks new query"){',
'  val h=Harness();val w=h.connect();h.isFinishing=true',
'  h.sample(w,w.url!!);check(w.callbacks.isEmpty())',
' }',
' verify("different WebView cannot provide style samples"){',
'  val h=Harness();h.connect();val other=WebView("https://garciloga.test/dashboard")',
'  h.sample(other,other.url!!);check(other.callbacks.isEmpty())',
' }',
' verify("Android 14 has no JS chrome polling"){',
'  val h=Harness();val w=h.connect();Build.VERSION.SDK_INT=34',
'  h.sample(w,w.url!!);check(w.callbacks.isEmpty())',
'  Build.VERSION.SDK_INT=35',
' }',
' verify("paused activity rejects both new queries and late replies"){',
'  val h=Harness();val w=h.connect();h.sample(w,w.url!!)',
'  h.pause();w.respond(0,"\\"dark|private\\"")',
'  h.sample(w,w.url!!)',
'  check(h.applied.isEmpty() && w.callbacks.size==1)',
' }',
' verify("resuming foreground permits a fresh trusted sample"){',
'  val h=Harness();val w=h.connect();h.pause();h.resume()',
'  h.sample(w,w.url!!);w.respond(0,"\\"light|public\\"")',
'  check(h.applied==listOf(Pair(false,false)))',
' }',
' println("KOTLIN_CHROME_PASS="+count)',
'}'
].join('\n');

test('F3 Kotlin: compiled production appearance callbacks reject stale responses',t=>{
 const compiler=spawnSync('kotlinc',['-version'],{encoding:'utf8',timeout:30000});
 if(compiler.error?.code==='ENOENT'){t.skip('BLOCKED: Kotlin compiler absent');return}
 assert.equal(compiler.status,0,compiler.stderr);
 const java=spawnSync('java',['-version'],{encoding:'utf8',timeout:30000});
 if(java.error?.code==='ENOENT'){t.skip('BLOCKED: Java absent');return}
 assert.equal(java.status,0,java.stderr);
 const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-chrome-'));
 try{
  const input=join(dir,'ChromeSmoke.kt'),jar=join(dir,'ChromeSmoke.jar');
  writeFileSync(input,prefix+'\n'+actual+'\n'+suffix+'\n');
  const compile=spawnSync('kotlinc',[input,'-include-runtime','-d',jar],{
   encoding:'utf8',timeout:110000,maxBuffer:3*1024*1024
  });
  assert.equal(compile.status,0,'Compile failed:\n'+compile.stderr);
  const result=spawnSync('java',['-jar',jar],{encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,'Native chrome state test failed:\n'+result.stderr+'\n'+result.stdout);
  assert.match(result.stdout,/KOTLIN_CHROME_PASS=12/);
  assert.equal((result.stdout.match(/^PASS /gm)??[]).length,12);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
