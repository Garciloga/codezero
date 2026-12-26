/**
 * Orbit X F1: read-only Chromium computed-style parity for the three
 * legacy foregrounds removed from vivo.css.
 *
 * node scripts/orbit-x-browser-color-cascade-check.mjs
 *
 * In a self-contained fixture, reintroduces ONLY the previous declarations
 * between Vivo and Custom Appearance, then asserts the actual CSS cascade
 * is equivalent after their removal. Tests light, dark, resolved custom
 * palette, desktop and mobile widths. No Next, Supabase, remote requests,
 * GitHub Actions, screenshots or writes to the repository.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

const vivo=readFileSync(new URL('../app/vivo.css',import.meta.url),'utf8');
const appearance=readFileSync(new URL('../app/custom-appearance.css',import.meta.url),'utf8');

// These are the exact declarations removed from the legacy Vivo layer.
// They are inserted before custom-appearance.css, never after it.
const oldDeclarations=[
 'html[data-design="vivo"] .btn.accent {color:var(--vivo-sidebar)}',
 'html[data-design="vivo"] .vivo-kpis .accent {color:var(--vivo-sidebar)}',
 'html[data-design="vivo"] .public-dark {color:#fff}'
].join('\n');

const modes=[
 {name:'light',appearance:'light',custom:false,
  colors:{accent:'#00a87e',sidebar:'#073a2d',selected:'#142b24',sidebarText:'#f0f8f4'}},
 {name:'dark',appearance:'dark',custom:false,
  colors:{accent:'#73d5bf',sidebar:'#0b1512',selected:'#0b1512',sidebarText:'#eef6f2'}},
 {name:'custom',appearance:'dark',custom:true,
  colors:{accent:'#7838be',sidebar:'#301949',selected:'#fff7e8',sidebarText:'#f7e4ff'}}
];
const html='<!doctype html><html data-design="vivo"><head><meta charset="utf-8"></head><body>'+
 '<main><button id="accent" class="btn accent">Accent</button>'+
 '<div class="vivo-kpis"><span id="kpi" class="accent">KPI</span></div>'+
 '<div id="dark-surface" class="public-dark">Dark surface</div></main></body></html>';
const fixtures={
 accent:{fg:'selected',bg:'accent'},
 kpi:{fg:'selected',bg:'accent'},
 'dark-surface':{fg:'sidebarText',bg:'sidebar'}
};

async function computed(browser,mode,width,withLegacy){
 const page=await browser.newPage({viewport:{width,height:750}});
 try{
  // Offline fixture: reject every URL load, including accidental images.
  await page.route('**/*',route=>route.abort());
  await page.setContent(html);
  const root=page.locator('html');
  await root.evaluate((element,mode)=>{
   element.dataset.appearance=mode.appearance;
   if(mode.custom)element.dataset.customPalette='true';
   const fields={
    '--vivo-accent':mode.colors.accent,'--vivo-sidebar':mode.colors.sidebar,
    '--vivo-selected-text':mode.colors.selected,
    '--vivo-sidebar-text':mode.colors.sidebarText,
    '--vivo-surface':'#fffefb','--vivo-text':'#142b24',
    '--vivo-primary':'#09634d','--fuente-cuerpo':'Arial',
    '--fuente-titulo':'Arial'
   };
   for(const [k,v] of Object.entries(fields))element.style.setProperty(k,v);
  },mode);
  await page.addStyleTag({content:vivo+'\n'+(withLegacy?oldDeclarations:'')+'\n'+appearance});
  return await page.evaluate(()=>{
   const ids=['accent','kpi','dark-surface'];
   return Object.fromEntries(ids.map(id=>{
    const css=getComputedStyle(document.getElementById(id));
    return [id,{color:css.color,background:css.backgroundColor}];
   }));
  });
 }finally{await page.close()}
}
function colorRgb(hex){
 const n=parseInt(hex.slice(1),16);
 return 'rgb('+((n>>16)&255)+', '+((n>>8)&255)+', '+(n&255)+')';
}

const browser=await chromium.launch({
 headless:true,
 ...(process.env.CODEZERO_BROWSER_EXECUTABLE?
  {executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE}:{}),
 args:['--no-sandbox','--disable-dev-shm-usage']
});
let checks=0;
try{
 for(const width of [375,1280]){
  for(const mode of modes){
   const before=await computed(browser,mode,width,true);
   const after=await computed(browser,mode,width,false);
   for(const [id,fields] of Object.entries(fixtures)){
    for(const [property,paletteField] of Object.entries(fields)){
     assert.equal(after[id][property],before[id][property],
      'CSS parity '+id+' '+property+' '+mode.name+' '+width);
     checks++;
     assert.equal(after[id][property],colorRgb(mode.colors[paletteField]),
      'Resolved palette '+id+' '+property+' '+mode.name+' '+width);
     checks++;
    }
   }
  }
 }
 console.log('PASS ORBIT_X_F1_CASCADE '+checks+'/'+checks+
  ' computed-style comparisons (3 palettes, 2 widths, 3 surfaces, 2 properties)');
}finally{await browser.close()}
