/** Local browser → private services → disposable PostgreSQL → sanitized React UI.
 * Auth identity is simulated; this does NOT certify live Next cookies/JWT/remote RLS.
 * No environment flags, remote migration, public activation or production writes.
 */
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import webpackPackage from 'next/dist/compiled/webpack/webpack.js';
import {academicDatabase,owner,outsider} from '../tests/helpers/detroid-academic-db.mjs';
import {loadTs} from '../tests/helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {comparisonPresentationService} from '../lib/detroid/comparison-presentation-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {ACCENTS,resolveDarkMode,contrastRatio} from '../lib/user-appearance.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {publicExperienceView} from '../app/components/detroid/experience/public-experience.ts';
import {publicComparisonView} from '../app/components/detroid/experience/public-comparison.ts';
import {redactCompetencyView} from '../app/components/detroid/experience/competency-public.ts';
const root=process.cwd(),folder=await mkdtemp(join(tmpdir(),'prisma-browser-'));
const {readPrismaExperience}=loadTs('lib/detroid/experience-reader.ts');
const {supabaseAttemptRepository,personalAttemptAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const db=await academicDatabase();let browser,checks=0;
const check=(value,label)=>{if(!value)throw Error(label);checks++;};
try{
 const client={async rpc(name,args){try{
  if(name!=='detroid_attempt_store')throw Error('UNEXPECTED_RPC');
  return {data:(await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt])).rows[0].result,error:null};
 }catch(error){return {data:null,error:{code:error.code}}}}};
 const actor={id:owner,active:true},repository=supabaseAttemptRepository(client,owner);
 const deps={repository,access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,allowSavedComparison:async()=>true};
 const service=attemptService(deps),comparison=comparisonPresentationService(deps);
 const ids=['11111111-aaaa-4111-8111-111111111111','11111111-bbbb-4111-8111-111111111111'];
 for(const [index,id] of ids.entries()){
  let row=await service.start(actor,{id,company:'Horizonte',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1});
  for(const [node,choice] of [['request','promise'],['commitment','check'],['review',index?'maintain':'recover']]){
   row=await service.submit(actor,id,row.revision,{requestId:id+'_'+node,node,choice,reason:'Revisé los datos y las alternativas disponibles.',confidence:70,assistance:'independent'});
  }
 }
 const context={actor,service,comparison,readCompetencies:async()=>canonicalCompetencyView([],{userId:owner,organizationId:null},null),revalidate:async()=>true};
 const data=await readPrismaExperience(context,{attemptId:ids[0],compareId:ids[1],locale:'es'});
 check(data.views.comparison.kind==='ready','comparison connected');
 const safe={lease:data.lease,locale:'es',views:{experience:publicExperienceView(data.views.experience),comparison:publicComparisonView(data.views.comparison),competencies:redactCompetencyView(data.views.competencies),enterprise:{kind:'denied'}}};
 check(!JSON.stringify(safe.views.comparison).includes('Revisé'),'comparison reasons excluded');
 let denied=false;try{await service.journey({id:outsider,active:true},ids[0]);}catch{denied=true;}check(denied,'foreign owner denied');
 denied=false;try{await readPrismaExperience({...context,revalidate:async()=>false},{attemptId:ids[0],locale:'es'});}catch{denied=true;}check(denied,'revoked session denied');
 await writeFile(join(folder,'ts-loader.cjs'),`const ts=require(${JSON.stringify(join(root,'node_modules/typescript'))});module.exports=function(s){return ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;};`);
 await writeFile(join(folder,'css-loader.cjs'),`module.exports=function(s){const prefix=require('path').basename(this.resourcePath).replace(/[^a-z]/gi,'_');const names={};s=s.replace(/\\.([a-zA-Z_][a-zA-Z0-9_-]*)/g,(_,n)=>{names[n]=prefix+'_'+n;return '.'+names[n]}).replace(/:global\\(([^)]+)\\)/g,'$1');return 'const style=document.createElement("style");style.textContent='+JSON.stringify(s)+';document.head.append(style);export default '+JSON.stringify(names)+';'};`);
 await writeFile(join(folder,'entry.js'),`import React from 'react';import {createRoot} from 'react-dom/client';import Surface from ${JSON.stringify(join(root,'app/components/detroid/experience/experience-surface.tsx'))};createRoot(document.getElementById('root')).render(React.createElement(Surface,window.fixture));`);
 await new Promise((accept,reject)=>webpackPackage.webpack({mode:'production',target:'web',entry:join(folder,'entry.js'),output:{path:folder,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.js'],modules:[join(root,'node_modules')],alias:{'server-only':false}},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:join(folder,'ts-loader.cjs')},{test:/\.css$/,use:join(folder,'css-loader.cjs')}]},optimization:{minimize:false}},(error,stats)=>error||stats?.hasErrors()?reject(error??Error(stats.toString({all:false,errors:true}))):accept()));
 const bundle=await readFile(join(folder,'bundle.js'),'utf8');
 const appearance=await readFile('app/user-appearance.css','utf8');
 for(const [hour,dark] of [[7,true],[8,false],[18,false],[19,true]])check(resolveDarkMode('schedule',false,hour)===dark,'existing theme clock '+hour);
 check(!bundle.includes('sourceRubric')&&!bundle.includes('The customer wants a resolution date'),'private registries excluded');
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.setContent('<html lang="es"><head><style>*{box-sizing:border-box}'+appearance+'</style></head><body style="margin:8px;font:16px system-ui"><main id="root"></main></body></html>');
  await page.evaluate(({safe,theme,accent})=>{window.fixture=safe;document.documentElement.dataset.appearance=theme;document.documentElement.style.setProperty('--user-accent',accent);}, {safe,theme,accent:ACCENTS.green[theme]});
  await page.addScriptTag({content:bundle});
  await expect(page.getByRole('heading',{name:'Árbol de decisiones',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Comparador de intentos',exact:true})).toBeVisible();
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'responsive '+width+'/'+theme);
  await page.getByRole('button',{name:'Acercar',exact:true}).click();
  await expect(page.locator('output').first()).toHaveText('125%');checks++;
  await page.getByRole('button',{name:'Decisión anterior',exact:true}).click();
  check(await page.evaluate(()=>document.activeElement?.tagName==='BUTTON'),'keyboard focus after navigation');
  const colors=await page.getByRole('heading',{name:'Árbol de decisiones',exact:true}).evaluate(el=>{let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;return [getComputedStyle(el).color,getComputedStyle(bg).backgroundColor];});
  const hex=c=>'#'+c.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('');
  check(contrastRatio(...colors.map(hex))>=4.5,'heading contrast '+theme);
  await page.screenshot({path:join(folder,width+'-'+theme+'.png'),fullPage:true});
 }
 await page.emulateMedia({forcedColors:'active'});check(await page.getByRole('heading',{name:'Árbol de decisiones',exact:true}).isVisible(),'forced colors content');
 check(errors.length===0,'no browser errors: '+errors.join(';'));
 console.log(JSON.stringify({status:'PASS',checks,folder,database:'disposable PostgreSQL/PGlite',auth:'simulated identity; live Auth NOT RUN',screenshots:8}));
}finally{await browser?.close();await db.close();}
