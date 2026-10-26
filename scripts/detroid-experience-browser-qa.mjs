/** Isolated display widgets with labeled development fixtures; no API or real identity. */
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import ts from 'typescript';
import webpackPackage from 'next/dist/compiled/webpack/webpack.js';
import {chromium} from 'playwright';
import {detroidCopy} from '../lib/localization/detroid.ts';
import {detroidExperienceCopy} from '../lib/localization/detroid-experience.ts';
const root=resolve(import.meta.dirname,'..'),folder=await mkdtemp(join(tmpdir(),'detroid-experience-qa-'));
let browser,checks=0;
const check=(value,message)=>{if(!value)throw Error(message);checks++;};
try{
 const source=await readFile(join(root,'app/components/detroid-experience.tsx'),'utf8');
 await writeFile(join(folder,'component.cjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText);
 await writeFile(join(folder,'entry.cjs'),`const React=require('react');const {createRoot}=require('react-dom/client');const Component=require('./component.cjs').default;createRoot(document.getElementById('root')).render(React.createElement(Component,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.cjs'),output:{path:folder,filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8'),css=await readFile(join(root,'app/components/detroid-player.css'),'utf8');
 browser=await chromium.launch({headless:true,executablePath:process.env.DETROID_CHROMIUM??'/usr/bin/chromium'});
 const context=await browser.newContext(),page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 for(const locale of ['es','en','pt','fr'])for(const width of [320,360,390,412,480,960,1440])for(const theme of ['light','dark']){
  const copy=detroidCopy(locale),labels=detroidExperienceCopy(locale);
  const fixture={attempt:{company:'DEVELOPMENT FIXTURE · Horizonte',current:'known',finished:false,nodes:[{id:'known',title:copy.decision}]},copy,labels,targets:{journey:'journey',decision:'decision',attempts:'attempts'}};
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce',colorScheme:theme});
  await page.setContent(`<!doctype html><html lang="${locale}" data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:0;background:${theme==='dark'?'#102134':'#fff'};color:${theme==='dark'?'#edf7fa':'#142535'}}${css}</style></head><body><main class="detroid-player"><div id="root"></div><section id="attempts"></section><section id="journey"></section><section id="decision"></section></main><script>window.fixture=${JSON.stringify(fixture).replaceAll('<','\\u003c')}</script></body></html>`);
  await page.addScriptTag({content:bundle});await page.getByRole('navigation',{name:labels.navigation}).waitFor();
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow: '+locale+'/'+width+'/'+theme);
  check(await page.getByRole('link').count()===3,'All shortcuts present');
  check(await page.getByRole('link').evaluateAll(links=>links.every(link=>link.getBoundingClientRect().height>=44)),'Touch target minimum');
  await page.getByRole('link',{name:copy.journey.title,exact:true}).focus();
  check(await page.getByRole('link',{name:copy.journey.title,exact:true}).evaluate(link=>link===document.activeElement),'Keyboard focus');
 }
 const labels=detroidExperienceCopy('fr');
 await context.setOffline(true);await page.getByText(labels.offline,{exact:true}).waitFor();check(true,'Offline explicitly announced');
 await context.setOffline(false);await page.getByText(labels.connection,{exact:true}).waitFor();check(true,'Network recovery does not claim save');
 await page.screenshot({path:join(folder,'widgets-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(folder,'widgets-mobile.png'),fullPage:true});
 check(errors.length===0,'No browser errors');
 console.log(JSON.stringify({status:'PASS',checks,locales:['es','en','pt','fr'],viewports:[320,360,390,412,480,960,1440],themes:['light','dark'],fixture:'development display data; no API',artifacts:folder}));
}finally{await browser?.close();}
