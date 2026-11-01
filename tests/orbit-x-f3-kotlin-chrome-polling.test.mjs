import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// Compile and execute the actual Runnable from MainActivity.kt, not a copy.
// Handler/WebView are deterministic local JVM doubles, not the Android SDK.
const native=readFileSync(new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8');
const begin=native.indexOf('    private val chromeSync = object : Runnable {');
const end=native.indexOf('\n\n    /** Colores nativos',begin);
assert.ok(begin>=0&&end>begin,'Native chromeSync Runnable missing');
const runnable=native.slice(begin,end);
assert.match(runnable,/chromePollingActive/);

const prefix=[
'object Build { object VERSION { var SDK_INT=35 } }',
'class WebView(var url:String?)',
'class HandlerDouble {',
' val queued=mutableListOf<Runnable>()',
' fun post(r:Runnable){queued.add(r)}',
' fun postDelayed(r:Runnable,delay:Long){check(delay==1500L);queued.add(r)}',
' fun removeCallbacks(r:Runnable){queued.removeAll{it===r}}',
' fun drain(){val tasks=queued.toList();queued.clear();tasks.forEach{it.run()}}',
'}',
'class Harness {',
' private var chromePollingActive=false',
' var isFinishing=false',
' var isDestroyed=false',
' private lateinit var browser:WebView',
' private val chromeHandler=HandlerDouble()',
' var samples=0',
' private fun syncChromeWithPage(view:WebView,url:String){samples++}',
' fun initialize(){browser=WebView("https://garciloga.test/")}',
' fun start(){chromePollingActive=true;chromeHandler.removeCallbacks(chromeSync);chromeHandler.post(chromeSync)}',
' fun pause(){chromePollingActive=false;chromeHandler.removeCallbacks(chromeSync)}',
' fun runLate()=chromeSync.run()',
' fun step()=chromeHandler.drain()',
' fun pending()=chromeHandler.queued.size',
].join('\n');

const checks=[
'}',
'fun main(){',
' var passed=0',
' fun verify(name:String,block:()->Unit){',
'  try{block();passed++;println("PASS "+name)}',
'  catch(t:Throwable){throw IllegalStateException("FAIL "+name,t)}',
' }',
' verify("first foreground tick polls and schedules exactly once"){',
'  val h=Harness();h.initialize();h.start();h.step()',
'  check(h.samples==1 && h.pending()==1)',
' }',
' verify("pause removes queued periodic poll"){',
'  val h=Harness();h.initialize();h.start();h.step();h.pause()',
'  check(h.samples==1 && h.pending()==0)',
' }',
' verify("already-dispatched callback cannot requeue after pause"){',
'  val h=Harness();h.initialize();h.start();h.pause();h.runLate()',
'  check(h.samples==0 && h.pending()==0)',
' }',
' verify("resume makes exactly one fresh poll"){',
'  val h=Harness();h.initialize();h.start();h.step();h.pause()',
'  h.start();h.step();check(h.samples==2 && h.pending()==1)',
' }',
' verify("destroying activity cannot poll or reschedule"){',
'  val h=Harness();h.initialize();h.start();h.isDestroyed=true;h.step()',
'  check(h.samples==0 && h.pending()==0)',
' }',
' verify("finishing activity cannot poll or reschedule"){',
'  val h=Harness();h.initialize();h.start();h.isFinishing=true;h.step()',
'  check(h.samples==0 && h.pending()==0)',
' }',
' verify("Android 14 does not start periodic JS polling"){',
'  Build.VERSION.SDK_INT=34',
'  val h=Harness();h.initialize();h.start();h.step()',
'  check(h.samples==0 && h.pending()==0)',
'  Build.VERSION.SDK_INT=35',
' }',
' verify("rapid repeated resumes keep just one pending callback"){',
'  val h=Harness();h.initialize();h.start();h.start();h.start()',
'  check(h.pending()==1);h.step();check(h.samples==1 && h.pending()==1)',
' }',
' println("KOTLIN_POLLING_PASS="+passed)',
'}'
].join('\n');

test('F3 Kotlin: native periodic chrome Runnable stops cleanly during pause',t=>{
 const compiler=spawnSync('kotlinc',['-version'],{encoding:'utf8',timeout:30000});
 if(compiler.error?.code==='ENOENT'){t.skip('BLOCKED: Kotlin compiler absent');return}
 assert.equal(compiler.status,0,compiler.stderr);
 const java=spawnSync('java',['-version'],{encoding:'utf8',timeout:30000});
 if(java.error?.code==='ENOENT'){t.skip('BLOCKED: Java absent');return}
 assert.equal(java.status,0,java.stderr);
 const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-polling-'));
 try{
  const src=join(dir,'PollingSmoke.kt'),jar=join(dir,'PollingSmoke.jar');
  writeFileSync(src,prefix+'\n'+runnable+'\n'+checks+'\n');
  const compiled=spawnSync('kotlinc',[src,'-include-runtime','-d',jar],{encoding:'utf8',timeout:110000,maxBuffer:3*1024*1024});
  assert.equal(compiled.status,0,'Kotlin compile error: '+compiled.stderr);
  const run=spawnSync('java',['-jar',jar],{encoding:'utf8',timeout:15000});
  assert.equal(run.status,0,'Kotlin polling regression: '+run.stderr+'\n'+run.stdout);
  assert.match(run.stdout,/KOTLIN_POLLING_PASS=8/);
  assert.equal((run.stdout.match(/^PASS /gm)??[]).length,8);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
