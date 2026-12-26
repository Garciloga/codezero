/** Local component interaction QA. No application session, provider or remote DB. */
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
const root=process.cwd();const day=new Date().toISOString().slice(0,10);
const campaign='10000000-0000-4000-8000-000000000004';let scenario='blocked';const calls=[];let blockedRemote=0;
const bundle=await build({stdin:{contents:"import React from 'react';import {createRoot} from 'react-dom/client';import Panel from './app/admin/crm/commercial-next-form';createRoot(document.getElementById('root')).render(<Panel {...window.__fixture}/>);",resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',platform:'browser',define:{'process.env.NODE_ENV':'"production"'}});
const css=['crm-premium.css','crm-owner-premium.css','crm-pro.css'].map(f=>readFileSync(root+'/app/admin/crm/'+f,'utf8')).join('\n');
const server=createServer(async(req,res)=>{
 if(req.method==='POST'){
  let body='';for await(const c of req)body+=c;
  const fields=await new Response(body,{headers:{'Content-Type':req.headers['content-type']}}).formData();
  const requestId=fields.get('request_id');const repeated=calls.some(c=>c.scenario===scenario&&c.requestId===requestId);
  calls.push({scenario,body,requestId,repeated});
  if(scenario==='lost'&&!repeated){req.socket.destroy();return;}
  if(scenario==='malformed'){res.writeHead(200,{'Content-Type':'application/json'});res.end('incomplete');return;}
  if(scenario==='session'){res.writeHead(404);res.end();return;}
  const data={code:scenario==='accepted'?'commercial_accepted':scenario==='lost'?'commercial_repeated':'commercial_no_consent',nextRequestId:randomUUID(),requestDay:day,
   ...(scenario==='accepted'?{campaignId:campaign}:{diagnostic:{contacts:2,missingConsent:2,companiesWithLanguage:0}})};
  setTimeout(()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(data));},500);return;
 }
 const blocked=scenario==='blocked';const props={requestId:randomUUID(),requestDay:day,ready:!blocked,
  ...(blocked?{blockedCode:'commercial_no_consent'}:{}),initialDiagnostics:{contacts:blocked?1102:2,missingConsent:blocked?1102:0,companiesWithLanguage:blocked?0:1}};
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
 res.end('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'body{margin:0;padding:14px;background:#0b2a21;color:#eef6ef;font:16px/1.5 Arial;--vivo-text:#eef6ef;--vivo-muted:#bbccc0;--vivo-border:#355344;--vivo-surface:#15352a} .btn{display:inline-flex;background:#ff916a;color:#153025;border:0;border-radius:999px;padding:14px 20px;font:700 16px Arial;min-height:48px;max-width:100%;white-space:normal}button:disabled{opacity:.55}a{color:#ffb49a} .fixture-label{font-size:12px;color:#c2d1c5}.crm-card{padding:20px}</style><p class="fixture-label">Prueba local · datos ficticios · sin envíos</p><div id="root" class="crm-x crm-owner-ui"></div><script>window.__fixture='+JSON.stringify(props)+'</script><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.HARKAT_QA_BROWSER||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});
await page.route('**/*',route=>{if(route.request().url().startsWith(base))return route.continue();blockedRemote++;return route.abort();});
const button=page.getByRole('button',{name:'Enviar al siguiente prospecto'});const checks=[];
try{
 await page.goto(base);await expect(button).toBeDisabled();await expect(page.getByRole('status')).toContainText('falta registrar el permiso');
 if(calls.length)throw Error('Preflight sent a POST');checks.push('blocked preflight visible with no POST');
 scenario='no-consent';await page.goto(base);await expect(button).toBeEnabled();await button.scrollIntoViewIfNeeded();await button.click();
 await expect(page.getByRole('status')).toContainText('Comprobando');
 await page.locator('form').evaluate(form=>form.requestSubmit());
 await expect(page.getByRole('status')).toContainText('No se envió ningún correo');await expect(button).toBeDisabled();
 if(calls.filter(c=>c.scenario==='no-consent').length!==1)throw Error('Repeated form submission sent twice');
 await expect(page.getByRole('status')).toBeInViewport();if(page.url()!==base+'/')throw Error('Feedback navigated away');
 mkdirSync('/workspace/scratch',{recursive:true});await page.screenshot({path:'/workspace/scratch/send-feedback-mobile-fixed.png',fullPage:true});
 checks.push('pending, single POST, inline failure in viewport without navigation');
 scenario='accepted';await page.goto(base);await button.click();await expect(page.getByRole('status')).toContainText('proveedor aceptó');
 await expect(page.getByRole('link',{name:'Ver destinatario y estado del envío'})).toHaveAttribute('href','/admin/crm/comunicaciones/'+campaign);await expect(button).toBeEnabled();
 await button.click();await expect(page.getByRole('status')).toContainText('proveedor aceptó');
 const accepted=calls.filter(c=>c.scenario==='accepted');if(accepted.length!==2||accepted[0].requestId===accepted[1].requestId)throw Error('Next explicit click did not receive a fresh token');
 checks.push('confirmed status and campaign link; next explicit click uses a fresh token');
 scenario='lost';await page.goto(base);await button.click();await expect(page.getByRole('status')).toContainText(/No pudimos confirmar el resultado|Esta solicitud ya se procesó/);await expect(button).toBeDisabled();
 const lost=calls.filter(c=>c.scenario==='lost');if(!lost.length||new Set(lost.map(c=>c.requestId)).size!==1||lost.filter(c=>!c.repeated).length!==1)throw Error('Transport replay selected another request');checks.push('lost response blocks new sends; transport replay retains request ID');
 scenario='malformed';await page.goto(base);await button.click();await expect(page.getByRole('status')).toContainText('No pudimos confirmar el resultado');await expect(button).toBeDisabled();
 if(calls.filter(c=>c.scenario==='malformed').length!==1)throw Error('Malformed response retried');checks.push('unreadable response blocks retries');
 scenario='session';await page.goto(base);await button.click();await expect(page.getByRole('status')).toContainText('Tu sesión no permite');await expect(button).toBeDisabled();checks.push('expired session visible');
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile overflow');
 if(blockedRemote)throw Error('Unexpected external request');
 console.log(JSON.stringify({pass:checks.length,checks,remoteCalls:blockedRemote,emailsSent:0}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
