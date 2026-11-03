// Real portal + reused offer UI + finance handoff → actual handlers → all schemas.
// Auth sessions and SDK transport are fixtures; this does not certify hosted Auth/Stripe.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {integratedHttpFixture} from '../../tests/fixtures/talent-integrated-http.mjs';
import {prepareOffer} from '../../tests/fixtures/talent-integrated-offer.mjs';
import {users,ORG_A} from '../../tests/fixtures/talent-integrated.mjs';
const require=createRequire(import.meta.url),root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'talent12-browser-'));
const out=join(root,'reports/talent-integration-12/browser/12-composed');mkdirSync(out,{recursive:true});
const f=await integratedHttpFixture();let browser,server,base,actor=users.candidateA;
const checks=[],errors=[];
try{
 await f.publish();const initial=await f.asUser(actor,async()=>f.source.portal.portalData(await f.source.portal.candidateContext(ORG_A)));
 const loader=join(temp,'loader.cjs');writeFileSync(loader,`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(s){return this.resourcePath.endsWith('.css')?"export default new Proxy({},{get:(_,k)=>String(k)})":ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText}`);
 writeFileSync(join(temp,'entry.tsx'),`import React,{useState} from 'react';import{createRoot}from'react-dom/client';
 import Portal from ${JSON.stringify(join(root,'app/talent/candidate/[organizationId]/portal.tsx'))};
 import Handoff from ${JSON.stringify(join(root,'app/components/talent-hiring-handoff.tsx'))};
 function Finance(){const [data,setData]=useState(null),[error,setError]=useState('');async function refresh(){const r=await fetch('/api/talent/finance?organization=${ORG_A}');setData(await r.json())}React.useEffect(()=>{void refresh()},[]);return data?<><Handoff org='${ORG_A}' queue={data.hiringQueue} projects={data.projects} busy={false} onConfirm={async command=>{const r=await fetch('/api/talent/finance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organization:'${ORG_A}',operation:'hire',command})});if(!r.ok){setError(JSON.stringify(await r.json()));return null}await refresh();return true}}/><p role='status'>{error}</p></>:<p>Cargando</p>}
 createRoot(document.getElementById('root')!).render(location.pathname==='/finance'?<Finance/>:<Portal organizationId='${ORG_A}' initial={${JSON.stringify(initial)}}/>);`);
 await new Promise((resolve,reject)=>require('next/dist/compiled/webpack/webpack').webpack({mode:'development',devtool:false,entry:join(temp,'entry.tsx'),output:{path:temp,filename:'bundle.js',publicPath:'/'},resolve:{extensions:['.tsx','.ts','.js'],modules:[join(root,'node_modules'),'node_modules']},module:{rules:[{test:/\.tsx?$/,use:loader},{test:/\.css$/,use:loader}]}},(e,s)=>e?reject(e):s.hasErrors()?reject(Error(s.toString({all:false,errors:true}))):resolve()));
 server=createServer(async(req,res)=>{
  try{
   if(req.url.startsWith('/api/')){
    const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);
    const kind=req.url.includes('/candidate/')?'candidate':req.url.includes('/hiring')?'hiring':'finance';
    const request=new Request(base+req.url,{method:req.method,headers:req.headers,...(body.length?{body}: {})});
    const response=await f.asUser(actor,()=>f.source[kind][req.method](request,{params:Promise.resolve({organizationId:ORG_A})}));
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
   }
   if(req.url.endsWith('.js')){res.setHeader('content-type','text/javascript');res.end(readFileSync(join(temp,req.url.slice(1))));return;}
   res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Talent QA local</title><div id="root"></div><script src="/bundle.js"></script></html>');
  }catch(e){res.writeHead(500);res.end(String(e));}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('button',{name:'Oportunidades',exact:true}).click();
 await page.locator('input[name="processing"]').check();await page.locator('input[name="sharing"]').check();
 await page.getByRole('button',{name:'Postularme',exact:true}).click();await page.getByText('Cambios guardados.',{exact:true}).waitFor();
 const app=(await f.db.query('select id from talent_applications where vacancy_id=$1',[f.vacancy])).rows[0].id;checks.push('mobile portal → published vacancy → explicit consent → scoped application');
 const {offer,project}=await prepareOffer(f,app);
 await page.getByRole('button',{name:'Ofertas',exact:true}).click();await page.getByLabel('Oferta',{exact:true}).selectOption(offer);
 await page.getByRole('button',{name:'Abrir',exact:true}).click();await page.getByRole('heading',{name:/Condiciones de la oferta/}).waitFor();
 assert.equal(await page.getByLabel('Mis ofertas',{exact:true}).count(),0,'candidate cannot switch to staff mode');
 await page.getByLabel('Motivo',{exact:true}).fill('Acepto estas condiciones revisadas.');await page.getByRole('button',{name:'Aceptar',exact:true}).click();await page.getByText('Aceptada',{exact:true}).waitFor();
 assert.equal((await f.db.query('select count(*)::int n from talent07_accepted_outbox')).rows[0].n,1);checks.push('same portal → reused offer workbench → accepted outbox');
 actor=users.ownerA;await page.goto(base+'/finance');await page.getByLabel('Contrato empresarial aceptado').selectOption(project);
 await page.getByLabel('Evidencia del inicio confirmado').fill('Inicio efectivo confirmado por responsable QA');await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Confirmar contratación',exact:true}).click();await page.getByText('Contratación confirmada.',{exact:true}).waitFor();
 const link=page.getByRole('link',{name:'Preparar incorporación y Academia'});assert.match(await link.getAttribute('href'),/placement_id=/);
 assert.equal((await f.db.query('select count(*)::int n from talent12_hire_inbox')).rows[0].n,1);assert.equal((await f.db.query('select count(*)::int n from talent_finance_invoices')).rows[0].n,0);
 checks.push('owner finance UI → confirmed start → placement + durable acknowledgment → contextual onboarding link; no charge');
 await page.screenshot({path:join(out,'mobile-handoff.png'),fullPage:true});assert.deepEqual(errors,[]);
 writeFileSync(join(out,'results.json'),JSON.stringify({status:'PASS',certified:false,scope:'real-components-handlers-all-schema-fixtures',checks,errors},null,2)+'\n');console.log('PASS composed browser: '+checks.join('; '));
}catch(e){writeFileSync(join(out,'results.json'),JSON.stringify({status:'FAIL',certified:false,checks,errors,error:String(e)},null,2)+'\n');throw e;}
finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await f.close();rmSync(temp,{recursive:true,force:true});}
