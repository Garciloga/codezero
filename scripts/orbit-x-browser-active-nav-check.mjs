/**
 * Orbit X F1 · active sidebar link parity in Chromium (offline fixture).
 * Command: node scripts/orbit-x-browser-active-nav-check.mjs
 * Requires installed @playwright/test and Chromium. Does not access a server,
 * connect to databases, create screenshots, alter branches or deploy.
 *
 * In narrow viewports a user-defined --vivo-selected-text must win; without
 * it the readable sidebar text color must remain the default. At >=901px the
 * existing Unified desktop rule remains authoritative for the foreground.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

const sources=['vivo.css','custom-appearance.css',
 'executive-structure-20261022.css','garciloga-unified-experience-20261024.css']
 .map(name=>readFileSync(new URL('../app/'+name,import.meta.url),'utf8'));
const originalHardcode='html[data-design="vivo"] .vivo-sidebar nav a[aria-current="page"]{color:#fff}';
const fixture='<!doctype html><html data-design="vivo"><head><meta charset="utf-8"></head>'+
 '<body><aside class="vivo-sidebar"><nav><a href="/inicio" aria-current="page">Inicio</a></nav></aside></body></html>';
const modes=[
 {name:'light',appearance:'light',selected:null,sidebarText:'#ffffff'},
 {name:'dark',appearance:'dark',selected:null,sidebarText:'#ecf5f0'},
 {name:'custom',appearance:'dark',selected:'#ffe1ae',sidebarText:'#edfbf5'}
];
function rgb(hex){
 const n=Number.parseInt(hex.slice(1),16);
 return 'rgb('+((n>>16)&255)+', '+((n>>8)&255)+', '+(n&255)+')';
}
async function readComputed(browser,width,mode,legacy){
 const page=await browser.newPage({viewport:{width,height:750}});
 try{
  await page.route('**/*',route=>route.abort());
  await page.setContent(fixture);
  await page.locator('html').evaluate((html,mode)=>{
   html.dataset.appearance=mode.appearance;
   if(mode.name==='custom')html.dataset.customPalette='true';
   const vars={
    '--vivo-sidebar':'#073a2d','--vivo-sidebar-card':'#0f4a3a',
    '--vivo-sidebar-text':mode.sidebarText,
    '--vivo-primary':'#00a87e','--vivo-accent':'#00a87e',
    '--vivo-text':'#142b24','--vivo-surface':'#fffefb',
    '--fuente-titulo':'Arial','--fuente-cuerpo':'Arial'
   };
   if(mode.selected)vars['--vivo-selected-text']=mode.selected;
   for(const [key,value] of Object.entries(vars))html.style.setProperty(key,value);
  },mode);
  const css=[sources[0],sources[1],sources[2],
   legacy?originalHardcode:'',sources[3]].join('\n');
  await page.addStyleTag({content:css});
  return page.locator('nav a[aria-current="page"]').evaluate(element=>{
   const style=getComputedStyle(element);
   return {color:style.color,background:style.backgroundColor,shadow:style.boxShadow};
  });
 }finally{await page.close()}
}
const browser=await chromium.launch({headless:true,
 ...(process.env.CODEZERO_BROWSER_EXECUTABLE?
  {executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE}:{})
});
let checks=0;
try{
 for(const width of [375,1280]){
  for(const mode of modes){
   const old=await readComputed(browser,width,mode,true);
   const current=await readComputed(browser,width,mode,false);
   const expected=width<901&&mode.selected?mode.selected:mode.sidebarText;
   assert.equal(current.color,rgb(expected),'selected nav color '+mode.name+' '+width);
   checks++;
   assert.equal(current.background,old.background,'background stable '+mode.name+' '+width);
   checks++;
   assert.equal(current.shadow,old.shadow,'active marker stable '+mode.name+' '+width);
   checks++;
   if(width<901 && (mode.selected||mode.sidebarText!=='#ffffff')){
    assert.notEqual(current.color,old.color,
     'mobile honors configured selected/sidebar text instead of legacy white');
    checks++;
   }else{
    assert.equal(current.color,old.color,'default light/desktop text is unchanged');
    checks++;
   }
  }
 }
 console.log('PASS ORBIT_X_F1_ACTIVE_NAV '+checks+'/'+checks+' browser assertions');
}finally{await browser.close()}
