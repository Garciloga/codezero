// Real React workbench in an isolated browser harness. API responses are QA fixtures.
// The separate tests/talent-05-flow.mjs exercises the real route/service/Postgres boundary.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {officialTemplate} from '../../lib/talent/assessment/domain.ts';
const require=createRequire(import.meta.url),root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'talent05-browser-'));
const webpackModule=require('next/dist/compiled/webpack/webpack');
const org='00000000-0000-4000-8000-000000000001',app='00000000-0000-4000-8000-000000000131',run='00000000-0000-4000-8000-000000000511';
const rubric=officialTemplate('customer_success');rubric.criteria=rubric.criteria.slice(0,2);
const room={run:{id:run,application_id:app,rubric_id:org},app:{id:app,vacancy_id:org},rubric,revisions:[],documents:[],interviews:[],
  candidate:{id:org,full_name:'Candidatura de prueba QA'},committee:[]};
const props={org,role:'recruiter',templates:[rubric],applications:[{id:app,name:'Candidatura de prueba QA',vacancy_id:org}],
  runs:[{id:run,application_id:app,rubric_id:org,created_at:'2026-11-03T12:00:00Z'}],rubrics:[{id:org,program:rubric.program,version:rubric.version}]};
let published;
const loader=join(temp,'loader.cjs');
writeFileSync(loader,`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(source){if(this.resourcePath.endsWith('.css'))return '';return ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText}`);
writeFileSync(join(temp,'entry.tsx'),`import React from "react";import{createRoot}from"react-dom/client";import Workbench from ${JSON.stringify(join(root,'app/talent/[organizationId]/assessment/workbench.tsx'))};createRoot(document.getElementById('root')!).render(<Workbench {...${JSON.stringify(props)}}/>);`);
const out=process.env.TALENT05_EVIDENCE_DIR??join(root,'docs/talent/evidence/talent-05');
mkdirSync(out,{recursive:true});
let browser,server,page;
try{
  await new Promise((resolvePromise,reject)=>webpackModule.webpack({
    mode:'development',devtool:false,entry:join(temp,'entry.tsx'),output:{path:temp,filename:'bundle.js'},
    resolve:{extensions:['.tsx','.ts','.js','.json'],modules:[join(root,'node_modules'),'node_modules']},
    module:{rules:[{test:/\.tsx?$/,use:loader},{test:/\.css$/,use:loader}]},
  },(error,stats)=>error?reject(error):stats.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolvePromise()));
  const css=readFileSync('app/ui/ui.css','utf8')+'\n'+readFileSync('app/talent/[organizationId]/assessment/assessment.css','utf8');
  server=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(readFileSync(join(temp,'bundle.js')));}
    else{res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+css+'</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  page=await browser.newPage();const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error('QA browser error:',e.message);});
  // The standalone bundle has no Next.js bootstrap. Supply only synthetic browser flags.
  await page.addInitScript(()=>{globalThis.process??={env:{NODE_ENV:'development'},browser:true};});
  await page.route('**/api/talent/**',async route=>{
    const request=route.request();
    if(request.method()==='GET')return route.fulfill({json:room});
    if(request.headers()['content-type']?.includes('multipart/form-data')){
      room.documents.push({id:org,name:'evidencia-qa.txt',mime:'text/plain',byte_size:9,sha256:'a'.repeat(64),client_shareable:false});
      return route.fulfill({json:{ok:true}});
    }
    const body=request.postDataJSON();
    if(body.action==='rubric')published=body.definition;
    if(body.action==='save'){
      assert.equal(body.expectedVersion,room.revisions[0]?.version??0);
      room.revisions.unshift({id:crypto.randomUUID(),version:body.expectedVersion+1,review:body.review,created_by:org,created_at:'2026-11-03T12:00:00Z'});
    }
    if(body.action==='committee')room.committee.push({id:org,...body,created_by:org,created_at:'2026-11-03T12:00:00Z'});
    return route.fulfill({json:{ok:true}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.getByRole('button',{name:'Cargar expediente',exact:true}).click();
  await page.getByRole('heading',{name:'Candidatura de prueba QA · Customer Success'}).waitFor();
  const first=page.locator('.t05-editor details').first();
  await first.getByRole('textbox',{name:/^Respuesta(?:\s|$)/}).fill('Respuesta observada de prueba');
  await first.getByRole('textbox',{name:/^Justificación observable(?:\s|$)/}).fill('Fuente de evidencia QA');
  await first.getByRole('button',{name:/Puntuación/}).click();
  await page.getByRole('option',{name:'3',exact:true}).click();
  await first.getByLabel(/^Comprobación de conocimientos:/).selectOption(String(rubric.criteria[0].knowledgeCheck.correctIndex));
  await page.getByRole('button',{name:'Guardar preliminar',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Borrador preliminar guardado'}).waitFor();
  assert.equal(room.revisions.length,1);assert.equal(room.revisions[0].review.status,'preliminary');
  const second=page.locator('.t05-editor details').nth(1);
  await second.locator('summary').click();
  await second.getByRole('textbox',{name:/^Justificación observable(?:\s|$)/}).fill('Sin evidencia suficiente para observar este criterio');
  await page.getByRole('textbox',{name:/^Recomendación revisable(?:\s|$)/}).fill('Solicitar evidencia adicional y revisar con el comité.');
  await page.getByRole('button',{name:'Validar como persona evaluadora',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Validación humana guardada'}).waitFor({timeout:10000}).catch(async e=>{
    console.error('Browser status:',await page.getByRole('status').textContent());
    console.error('Console errors:',errors);
    console.error('QA saved revisions:',JSON.stringify(room.revisions));
    throw e;
  });
  assert.equal(room.revisions[0].version,2);assert.equal(room.revisions[0].review.status,'human_validated');
  assert.equal(room.revisions[0].review.observations[1].score,null);
  await first.getByRole('textbox',{name:/^Notas internas(?:\s|$)/}).fill('Borrador sin guardar: conservar al subir evidencia');
  const chooserPromise=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Arrastra o toca para subir',exact:true}).click();
  const chooser=await chooserPromise;
  await chooser.setFiles({name:'evidencia-qa.txt',mimeType:'text/plain',buffer:Buffer.from('evidencia')});
  await page.getByRole('button',{name:'Subir documento',exact:true}).click();
  await page.getByRole('link',{name:'evidencia-qa.txt',exact:true}).waitFor();
  assert.equal(await first.getByRole('textbox',{name:/^Notas internas(?:\s|$)/}).inputValue(),'Borrador sin guardar: conservar al subir evidencia');
  await page.getByRole('button',{name:'Copiar plantilla seleccionada',exact:true}).click();
  await page.getByLabel('Identificador de la nueva versión',{exact:true}).fill('qa-edited-v2');
  const editor=page.locator('section').filter({has:page.getByRole('heading',{name:'Editar rúbrica y publicar otra versión',exact:true})});
  await editor.locator('summary').first().click();
  await editor.getByLabel('Peso del criterio',{exact:true}).first().fill('2');
  await page.getByRole('button',{name:'Publicar nueva versión',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Nueva versión publicada'}).waitFor();
  assert.equal(published.version,'qa-edited-v2');assert.equal(published.criteria[0].weight,2);
  assert.equal(rubric.criteria[0].weight,1);
  for(const width of [360,390,768,1440]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no horizontal document overflow at '+width);
    await page.screenshot({path:join(out,'workbench-'+width+'.png'),fullPage:true});
  }
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'browser.json'),JSON.stringify({fixture:true,widths:[360,390,768,1440],flow:['load','draft save','knowledge scoring','human validation','unobserved preserved','document upload','unsaved notes preserved','rubric version editing'],consoleErrors:errors},null,2)+'\n');
  console.log('PASS React browser: evaluation, knowledge scoring, protected upload, unsaved notes and rubric editor; no overflow at 360/390/768/1440; no console errors');
}finally{
  await browser?.close();if(server)await new Promise(r=>server.close(r));rmSync(temp,{recursive:true,force:true});
}
