/** Isolated component QA; no dev server, cookies, live database or production writes.
 * Uses the installed Next webpack and TypeScript, so no extra bundler is required.
 * Run: node scripts/detroid-journey-browser-qa.mjs
 */
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import ts from 'typescript';
import webpackPackage from 'next/dist/compiled/webpack/webpack.js';
import {chromium} from 'playwright';
import {journey,explore} from '../lib/detroid/retrospective.ts';
import {detroidJourneyNavigationCopy} from '../lib/localization/detroid-journey-navigation.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const root=resolve(import.meta.dirname,'..'),folder=await mkdtemp(join(tmpdir(),'detroid-journey-qa-'));
let browser;
try{
 const source=await readFile(join(root,'app/components/detroid-journey.tsx'),'utf8');
 const js=ts.transpileModule(source.replace("import './detroid-journey.css';",''),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 await writeFile(join(folder,'component.cjs'),js);
 await writeFile(join(folder,'entry.cjs'),`const React=require('react');const {createRoot}=require('react-dom/client');const Component=require('./component.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Component,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.cjs'),output:{path:folder,filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const labels={title:'Mi recorrido',simulated:'Empresa simulada',current:'Decisión actual',visited:'Recorrida',completed:'Finalizado',zoomIn:'Acercar',zoomOut:'Alejar',fit:'Ajustar vista',back:'Volver a la decisión actual',details:'Detalle',reason:'Justificación',confidence:'Seguridad declarada',guided:'Con ayuda',independent:'Sin ayuda',metrics:'Indicadores simulados: antes → después',cause:'Consecuencia observada de la decisión',known:'Opciones disponibles ahora',empty:'Todavía no hay decisiones registradas.',text:'Recorrido en texto',legend:'Solo se muestran decisiones recorridas y el punto actual.',review:'Este recorrido requiere revisión.',metricNames:{trust:'Confianza',capacity:'Capacidad',budget:'Presupuesto',risk:'Riesgo'},unknownMetric:'Indicador'};
 const cmd=(node,choice)=>({node,choice,requestId:node,reason:'Revisé los hechos y las alternativas.',confidence:70,assistance:'independent'});
 const complete=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
 const css=await readFile(join(root,'app/components/detroid-journey.css'),'utf8');
 for(const [name,commands] of [['active',complete.slice(0,1)],['complete',complete]]){
  const fixture={journey:journey(FIRST_CHAPTER,commands),company:'Horizonte <simulada>',labels,lang:'es',navigation:detroidJourneyNavigationCopy('es')};
  await writeFile(join(folder,name+'.html'),`<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:8px}${css}</style></head><body><main id="root"></main><script>window.fixture=${JSON.stringify(fixture).replaceAll('<','\\u003c')}</script><script src="bundle.js"></script></body></html>`);
 }
 const branchFixture={journey:explore(FIRST_CHAPTER,complete,{forkSequence:2,commands:[]},true).journey,company:'DEVELOPMENT · Horizonte',labels,lang:'es',kind:'exploration',forkSequence:2,navigation:detroidJourneyNavigationCopy('es')};
 await writeFile(join(folder,'exploration.html'),`<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:8px}${css}</style></head><body><main id="root"></main><script>window.fixture=${JSON.stringify(branchFixture).replaceAll('<','\\u003c')}</script><script src="bundle.js"></script></body></html>`);
 browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8');
 async function openFixture(name){
  // Render generated QA markup in memory; browsers can disable file:// navigation.
  const html=await readFile(join(folder,name+'.html'),'utf8');
  await page.setContent(html.replace('<script src="bundle.js"></script>',''));
  await page.addScriptTag({content:bundle});
 }
 let checks=0;
 const check=(condition,message)=>{if(!condition)throw Error(message);checks++;};
 for(const width of [320,360,390,412,480,960,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await openFixture('complete');
  await page.getByRole('heading',{name:'Mi recorrido'}).waitFor();
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflow at '+width+'/'+theme);
  const view=page.locator('.detroid-viewport');
  check(await view.evaluate(element=>element.scrollWidth>element.clientWidth)||width===1280,'Journey scroll stays inside viewport');
  check(await page.locator('[aria-current="step"]').evaluate(button=>{const box=button.closest('.detroid-viewport').getBoundingClientRect(),rect=button.getBoundingClientRect();return rect.left>=box.left&&rect.right<=box.right;}),'Resume reveals current node inside viewport');
  check(await page.evaluate(()=>document.activeElement===document.body),'Resume does not steal keyboard focus');
  const navigation=detroidJourneyNavigationCopy('es');
  await page.getByRole('button',{name:navigation.previous,exact:true}).click();
  check(await page.locator('.detroid-path button').nth(2).evaluate(button=>button===document.activeElement),'Previous visible point focuses locally');
  await page.getByRole('button',{name:navigation.next,exact:true}).click();
  check(await page.getByRole('button',{name:navigation.next,exact:true}).isDisabled(),'Next stops at last authorized point');
  check(await page.getByText(navigation.originalNotice,{exact:true}).count()===1,'Saved simulation never claims validated competence');
  const overview=page.locator('.detroid-overview');
  check(await overview.getByRole('button').count()===4,'Overview contains authorized nodes only');
  await overview.getByRole('button').first().click();
  check(await page.locator('.detroid-path button').first().evaluate(element=>element===document.activeElement),'Overview focuses corresponding node');
  await page.keyboard.press('End');
  check(await page.locator('.detroid-path button').last().evaluate(element=>element===document.activeElement),'End focuses last known node');
  await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');
  check(await page.locator('.detroid-path button').nth(1).evaluate(element=>element===document.activeElement),'Arrow navigation updates focus');
  check(await page.locator('.detroid-detail').evaluate(detail=>{const view=document.querySelector('.detroid-viewport');return innerWidth>=960?detail.getBoundingClientRect().left>view.getBoundingClientRect().left:detail.getBoundingClientRect().top>=view.getBoundingClientRect().bottom;}),'Responsive details placement');
  await page.getByRole('button',{name:'Acercar',exact:true}).click();
  check((await page.locator('output').textContent())==='125%','Zoom updates');
  await page.getByRole('button',{name:'Alejar',exact:true}).click();
  await page.locator('.detroid-path button').nth(1).click();
  await page.getByRole('button',{name:'Consecuencia observada de la decisión 1',exact:true}).click();
  check((await page.locator('.detroid-detail').textContent()).includes('Prometer una fecha inmediata'),'Causal link focuses source decision');
  await page.getByRole('button',{name:'Volver a la decisión actual',exact:true}).click();
  check(await page.locator('[aria-current="step"]').evaluate(element=>element===document.activeElement),'Return button restores keyboard focus');
  await page.getByText('Recorrido en texto',{exact:true}).click();
  check(await page.locator('details').getAttribute('open')!==null,'Text alternative opens');
  await page.getByRole('button',{name:'Ajustar vista',exact:true}).click();
  check((await page.locator('output').textContent())!=='125%','Fit control works');
 }
 await openFixture('active');await page.getByRole('heading',{name:'Mi recorrido'}).waitFor();
 check((await page.locator('.detroid-path li').count())===2,'Active journey contains only known nodes');
 check(!(await page.locator('body').textContent()).includes('Llegó la revisión'),'Future scene stays absent');
 check(await page.locator('.detroid-overview button').count()===2,'Overview excludes future nodes');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>{const button=document.querySelector('[aria-current="step"]'),box=button.closest('.detroid-viewport').getBoundingClientRect(),rect=button.getBoundingClientRect();return rect.left>=box.left&&rect.right<=box.right;});
 check(true,'Resize keeps selected current node visible');
 await page.screenshot({path:join(folder,'mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:900});await openFixture('complete');await page.getByRole('heading',{name:'Mi recorrido'}).waitFor();
 await page.screenshot({path:join(folder,'desktop.png'),fullPage:true});
 for(const width of [320,360,390,412,480,960,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await openFixture('exploration');await page.getByRole('heading',{name:'Mi recorrido'}).waitFor();
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const navigation=detroidJourneyNavigationCopy('es');
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Exploration has no page overflow: '+width+'/'+theme);
  check(await page.locator('[data-origin="shared"]').count()===1&&await page.locator('[data-origin="simulated"]').count()===1,'Shared prefix and fork are explicitly labeled');
  check(await page.getByText(navigation.explorationNotice,{exact:true}).count()===1,'Temporary/no independent evidence notice persists');
  check(!(await page.locator('body').textContent()).includes('Llegó la revisión'),'Exploration does not expose its future');
  await page.getByRole('button',{name:navigation.previous,exact:true}).click();
  check(await page.getByRole('button',{name:navigation.previous,exact:true}).isDisabled(),'Previous stops at first known point');
  await page.getByRole('button',{name:navigation.fork+' · 2',exact:true}).click();
  check(await page.locator('.detroid-path button').nth(1).evaluate(button=>button===document.activeElement),'Fork control focuses authorized branching point');
  check(await page.locator('[data-origin="shared"]').evaluate(button=>getComputedStyle(button).borderTopStyle)==='solid'&&await page.locator('[data-origin="simulated"]').evaluate(button=>getComputedStyle(button).borderTopStyle)==='dashed','Path distinction uses more than color');
 }
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(folder,'exploration-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(folder,'exploration-desktop.png'),fullPage:true});
 check(errors.length===0,'Browser runtime errors: '+errors.join(', '));
 console.log(JSON.stringify({status:'PASS',checks,viewports:[320,360,390,412,480,960,1440],themes:['light','dark'],fixture:'isolated component; simulated data',artifacts:folder}));
}catch(error){console.error('Detroid journey QA failed. Artifacts: '+folder);throw error;}
finally{await browser?.close();if(process.env.DETROID_QA_CLEAN==='1')await rm(folder,{recursive:true,force:true});}
