#!/usr/bin/env node
// Manual, offline Chromium smoke of real mobile CSS in synthetic markup.
// Not a substitute for authenticated Next.js, Android WebView or device QA.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const css=['app/mobile-vertical-safearea-20261022.css',
 'app/mobile-nav-breathing-20261022.css',
 'app/f6-mobile-shell-20261022.css',
 'app/mobile-viewport.css'].map(p=>readFileSync(join(root,p),'utf8')).join('\n');
const base='*{box-sizing:border-box}body{margin:0}'+
 'html{--vivo-bg:#0b1512;--vivo-sidebar:#14251f;--vivo-sidebar-text:#f5f7f4;'+
 '--vivo-surface:#172922;--vivo-text:#f5f7f4;--vivo-primary:#25a77c;--vivo-focus:#b5f2d7}'+
 '.vivo-shell{min-height:100dvh}.vivo-sidebar{background:var(--vivo-sidebar)}'+
 '.vivo-logo{display:flex;align-items:center;color:#fff}'+
 '.garciloga-mobile-tabs{display:grid;position:fixed;bottom:0;left:0;right:0;'+
 'background:var(--vivo-surface);z-index:20}'+
 '.garciloga-mobile-tabs a{display:flex;min-width:0;text-decoration:none;color:var(--vivo-text)}'+
 '.garciloga-mobile-tabs svg{flex:none}';
const quote=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function page(keyboard){
 const labels=['Inicio','Aprendizaje','Équipes','Communauté','Configuración'];
 const links=labels.map(label=>'<a href="#"><svg viewBox="0 0 20 20" aria-hidden="true">'+
 '<circle cx="10" cy="10" r="5"/></svg><span>'+label+'</span></a>').join('');
 return '<!doctype html><html data-design="vivo"'+(keyboard?' data-mobile-keyboard="true"':'')+
 '><head><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<style>'+base+'\n'+css+'</style></head><body><div class="vivo-shell">'+
 '<aside class="vivo-sidebar"><a class="vivo-logo" href="#">Garciloga</a>'+
 '<details class="vivo-mobile-navigation"><summary>Menú</summary><nav></nav></details></aside>'+
 '<div class="vivo-content"><main class="wrap"><h1>Inicio</h1></main></div>'+
 '<nav class="garciloga-mobile-tabs">'+links+'</nav></div></body></html>';
}
const cases=[
 ['320',320,720,false],['360',360,760,false],['390',390,820,false],
 ['430',430,880,false],['landscape',667,375,false],['ime-landscape',390,375,true]
];
const frames=cases.map(c=>'<iframe title="'+c[0]+'" width="'+c[1]+'" height="'+c[2]+
 '" srcdoc="'+quote(page(c[3]))+'"></iframe>').join('');
const reportScript=[
'window.addEventListener("load",function(){',
'var result=[...document.querySelectorAll("iframe")].map(function(frame){',
'var doc=frame.contentDocument;var dock=doc.querySelector(".garciloga-mobile-tabs");',
'var links=[...dock.querySelectorAll("a")];',
'var width=doc.documentElement.clientWidth;',
'var within=links.every(function(a){var r=a.getBoundingClientRect();',
'return r.left>=-1&&r.right<=width+1&&r.width>28;});',
'return {id:frame.title,width:width,overflow:doc.documentElement.scrollWidth>width+1,',
'tracks:getComputedStyle(dock).gridTemplateColumns.split(" ").length,',
'visible:getComputedStyle(dock).display!=="none",links:links.length,within:within,',
'dockHeight:Math.round(dock.getBoundingClientRect().height),',
'padding:parseFloat(getComputedStyle(doc.querySelector(".vivo-shell")).paddingBottom)};',
'});document.querySelector("#f3-report").textContent=JSON.stringify(result);',
'});'
].join('\n');
const pageHtml='<!doctype html><html><body>'+frames+
 '<pre id="f3-report">pending</pre><script>'+reportScript+'</script></body></html>';

let browser=process.env.CHROMIUM_BIN;
if(!browser){
 for(const candidate of ['chromium','chromium-browser','google-chrome']){
  if(spawnSync(candidate,['--version'],{encoding:'utf8',timeout:2000}).status===0){
   browser=candidate;break;
  }
 }
}
if(!browser){console.error('BLOCKED: no local Chromium executable');process.exit(2)}
const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-'));
try{
 const filename=join(dir,'fixture.html');writeFileSync(filename,pageHtml);
 const command=spawnSync(browser,['--headless','--no-sandbox','--disable-gpu',
 '--disable-dev-shm-usage','--disable-extensions','--no-first-run',
 '--disable-background-networking','--user-data-dir='+join(dir,'chromium-profile'),
 '--virtual-time-budget=3000','--dump-dom',
 'file://'+filename],{encoding:'utf8',timeout:20000,maxBuffer:8*1024*1024});
 const found=command.stdout?.match(/<pre id="f3-report">([^<]+)<\/pre>/);
 if(command.error||command.signal||command.status!==0||!found||found[1]==='pending'){
  // Environment/launch failure is BLOCKED, not a PASS and not a CSS FAIL.
  // This also catches Chromium exiting with code 0 but producing no DOM.
  console.error('BLOCKED: Chromium did not complete the isolated layout fixture. '
   +'exit='+String(command.status)+' signal='+String(command.signal)
   +' error='+String(command.error?.code??'none')
   +' stderr='+String(command.stderr??'').slice(-180));
  process.exitCode=2;
 }else{
 const results=JSON.parse(found[1].replaceAll('&quot;','"').replaceAll('&amp;','&'));
 assert.equal(results.length,cases.length);
 for(const result of results){
  assert.equal(result.overflow,false,result.id+' overflow');
  assert.equal(result.tracks,5,result.id+' grid tracks');
  assert.equal(result.links,5,result.id+' dock links');
  assert.equal(result.within,true,result.id+' items clipped');
  if(result.id==='ime-landscape'){
   assert.equal(result.visible,false,'IME dock remains visible');
   assert.equal(result.padding,0,'IME must remove reserved dock space');
  }else{
   assert.equal(result.visible,true,result.id+' hidden dock');
   assert.ok(result.padding>=result.dockHeight-2,result.id+' bottom reserve');
  }
 }
 console.log('PASS '+results.length+'/'+results.length+' Chromium synthetic layout cases');
 console.log(JSON.stringify(results,null,2));
 }
}finally{rmSync(dir,{recursive:true,force:true})}
