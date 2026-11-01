import assert from 'node:assert/strict';
import {readFileSync, mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {chromium, devices} from 'playwright';
import sharp from 'sharp';

// Read-only public-page QA plus the real workspace component rendered with
// synthetic permissions. No account, database credentials or mutations needed.
const origin=process.env.LEGIBILITY_QA_URL || 'http://127.0.0.1:3000';
const output=resolve(process.env.LEGIBILITY_QA_OUTPUT || 'test-results/legibility');
mkdirSync(output,{recursive:true});
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const require=createRequire(import.meta.url);
let locale='es';
const styles=new Proxy({}, {get:(_,key)=>String(key)});
const source=ts.transpileModule(read('app/components/workspace-switcher.tsx'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const module={exports:{}};
new Function('require','module','exports',source)(name=>{
 if(name==='next/link')return {__esModule:true,default:({prefetch,children,...props})=>React.createElement('a',props,children)};
 if(name.endsWith('line-icon'))return {__esModule:true,default:()=>React.createElement('svg',{width:20,height:20,'aria-hidden':true},React.createElement('circle',{cx:10,cy:10,r:8,fill:'none',stroke:'currentColor'}))};
 if(name.endsWith('localization/provider'))return {useLanguage:()=>({locale})};
 if(name.endsWith('.css'))return {__esModule:true,default:styles};
 return require(name);
},module,module.exports);
const Workspace=module.exports.default;
const css=read('app/components/workspace-switcher.module.css').replace(/:global\(([^)]+)\)/g,'$1');
const browser=await chromium.launch({headless:true,...(process.env.CODEZERO_BROWSER_EXECUTABLE?{executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE}:{})});
try{
 for(const [name,device] of [['desktop',{viewport:{width:1440,height:1000}}],['android',devices['Pixel 7']],['narrow',{viewport:{width:320,height:740},isMobile:true,hasTouch:true}]]){
  const context=await browser.newContext({...device,reducedMotion:'reduce'});
  await context.route('**/*',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
  const page=await context.newPage();
  const response=await page.goto(origin,{waitUntil:'networkidle',timeout:120000});
  assert.equal(response.status(),200);
  for(const theme of ['light','dark']){
   await page.evaluate(theme=>document.documentElement.dataset.appearance=theme,theme);
   await page.screenshot({path:resolve(output,`${name}-${theme}-public.png`),fullPage:false});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'public horizontal overflow');
   if(name==='desktop'){
    const colors=await page.locator('.public-hero').evaluate(hero=>[...hero.querySelectorAll('h1,h2,p,summary')].map(el=>({text:el.textContent.slice(0,35),color:getComputedStyle(el).color,fill:getComputedStyle(el).webkitTextFillColor})));
    const expected=theme==='light'?'rgb(20, 43, 36)':'rgb(238, 246, 242)';
    assert.equal(colors[1].color,expected,'hero heading uses content ink');
    for(const item of colors)assert.equal(item.fill,item.color,'text fill must match foreground: '+item.text);
    const targets=page.locator('.public-hero :is(h1,h2,p,summary,.pill)');
    const samples=await targets.evaluateAll(elements=>elements.filter(el=>el.getBoundingClientRect().height>0).map(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,color:getComputedStyle(el).color};}));
    await targets.evaluateAll(elements=>elements.forEach(el=>el.style.visibility='hidden'));
    const {data,info}=await sharp(await page.screenshot({fullPage:true})).removeAlpha().raw().toBuffer({resolveWithObject:true});
    const luminance=rgb=>rgb.map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    let minimum=Infinity;
    for(const sample of samples){const offset=(Math.floor(sample.y)*info.width+Math.floor(sample.x))*info.channels;const bg=luminance([...data.subarray(offset,offset+3)]);const fg=luminance(sample.color.match(/[\d.]+/g).slice(0,3).map(Number));const ratio=(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);minimum=Math.min(minimum,ratio);assert.ok(ratio>=4.5,`contrast ${ratio}: ${JSON.stringify(sample)}`);}
    await targets.evaluateAll(elements=>elements.forEach(el=>el.style.removeProperty('visibility')));
    console.log(name,theme,'minimum sampled text contrast',minimum.toFixed(2)+':1');
   }
  }
  // Keep the real page's complete CSS cascade; replace only its body content.
  await page.addStyleTag({content:css});
  for(const theme of ['light','dark'])for(const language of ['es','en','pt','fr'])for(const count of [2,4]){
   locale=language;
   const ids=count===2?['personal','platform']:['personal','team','company','platform'];
   const markup=renderToStaticMarkup(React.createElement(Workspace,{options:ids.map(id=>({id,href:'#'+id})),selected:'platform',onSelect:()=>{}}));
   await page.evaluate(({markup,theme,name})=>{
    document.documentElement.dataset.appearance=theme;
    document.body.innerHTML=`<div class="vivo-shell" data-menu-density="expanded"><aside class="vivo-sidebar" style="position:relative;width:${name==='desktop'?'240px':'100%'};max-width:100vw;height:auto"><details open data-navigation-ready="true" class="vivo-mobile-navigation"><summary>Menú</summary><nav>${markup}</nav></details></aside></div>`;
   },{markup,theme,name});
   const result=await page.locator('[data-workspace-switcher]').evaluate(wrapper=>({overflow:wrapper.scrollWidth>wrapper.clientWidth+1,labels:[...wrapper.querySelectorAll('.optionLabel')].map(el=>({text:el.textContent,width:el.clientWidth,height:el.clientHeight,line:parseFloat(getComputedStyle(el).lineHeight),overflow:el.scrollWidth>el.clientWidth+1})),links:[...wrapper.querySelectorAll('.option')].map(el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width}))}));
   assert.equal(result.overflow,false,JSON.stringify(result));
   for(const label of result.labels){assert.equal(label.overflow,false,JSON.stringify(label));assert.ok(label.height<=label.line*3+1,JSON.stringify(label));}
   for(const link of result.links)assert.ok(link.height>=44 && link.width>=150,JSON.stringify(link));
   if(language==='es'&&count===2)await page.screenshot({path:resolve(output,`${name}-${theme}-workspace.png`)});
  }
  await context.close();
  console.log('PASS',name,'both themes, four languages, two/four workspaces');
 }
}finally{await browser.close();}
