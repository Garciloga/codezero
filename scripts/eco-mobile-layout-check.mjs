// Garciloga 360° · comprobación de diseño móvil: renderiza los componentes reales del ecosistema (formulario,
// editor, acciones, contenido enriquecido) con el CSS real del sitio y mide desbordes a 320/360/390/412 px,
// en modo claro y oscuro, más objetivos táctiles de 44 px. No necesita sesión ni base de datos.
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const root=process.cwd(),out=fs.mkdtempSync(path.join(os.tmpdir(),'eco-ui-'));
const files=['app/teams/[organizationId]/eco/ui.tsx','app/teams/[organizationId]/eco/rich-body.tsx','app/teams/[organizationId]/eco/rich-editor.tsx','lib/eco/ecosystem.ts','lib/eco/rich-text.ts'];
for(const f of files){
 const src=fs.readFileSync(f,'utf8').replace(/^'use client';/,'');
 let js=ts.transpileModule(src,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 js=js.replace(/from\s+['"](\.{1,2}\/[^'"]+?)(\.ts)?['"]/g,(_,p)=>`from '${p}.mjs'`);
 const dest=path.join(out,f.replace(/\.tsx?$/,'.mjs'));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,js);
}
fs.symlinkSync(path.join(root,'node_modules'),path.join(out,'node_modules'));
const React=(await import('react')).default,{renderToStaticMarkup}=await import('react-dom/server');
const ui=await import(path.join(out,'app/teams/[organizationId]/eco/ui.mjs'));
const org='00000000-0000-4000-8000-000000000001';
const body='## Paso 1\nSaluda y **confirma** el problema con _calma_. [Guía](https://example.com/guia-larga-de-atencion-al-cliente-con-un-enlace-muy-largo)\n\n- Escucha activa\n- Resume en una frase\n1. Registra el caso\n> Nunca prometas fechas sin confirmar.';
const item={id:org,module_key:'studio',kind:'course',parent_id:null,title:'Atención al cliente nivel 1 con un título bastante largo para probar el ajuste',summary:'Resumen',content:{body,accent:'#1f4f8f'},state:'published',version:2,audience:'employees',team_id:null,tags:['soporte'],competency_keys:['empathy'],position_keys:['support'],prerequisites:[],owner_id:null,review_due:null,starts_at:null,duration_minutes:null,capacity:null,meeting_url:null,updated_at:'',published_at:null,submitted_by:null,auto_assign:false};
const markup=renderToStaticMarkup(React.createElement('main',{className:'wrap eco eco-item','data-branded':'true',style:{'--eco-accent':'#1f4f8f'}},
 React.createElement('h1',null,item.title),
 React.createElement(ui.Flash,{q:{done:'assign',result:'12'}}),React.createElement(ui.Flash,{q:{error:'SELF_APPROVAL'}}),
 React.createElement('section',{className:'card'},React.createElement(ui.Body,{text:body,org})),
 React.createElement('div',{className:'eco-row'},React.createElement(ui.Act,{org,action:'publish',module:'studio',item:org,label:'Publicar'}),React.createElement(ui.Act,{org,action:'retire',module:'studio',item:org,label:'Retirar',secondary:true})),
 React.createElement(ui.ItemForm,{org,module:'live',kind:'session',kinds:['session'],item:null,parents:[],teams:[{id:org,name:'Soporte'}]}),
 React.createElement(ui.ItemForm,{org,module:'studio',kind:'course',kinds:['academy','program','course','module','lesson'],item,parents:[item],teams:[],credentials:[{id:org,name:'Soporte nivel 1'}]}),
 React.createElement('table',null,React.createElement('tbody',null,React.createElement('tr',null,['Persona con nombre largo','Completado','92','Calificar'].map(t=>React.createElement('td',{key:t},t)))))));
const css=fs.readdirSync('app').filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync(path.join('app',f),'utf8').replace(/@import[^;]+;/g,'')).join('\n');
const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>${markup}</body></html>`;
const browser=await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium')?{executablePath:'/opt/pw-browsers/chromium'}:{});const failures=[];let checks=0;
for(const scheme of ['light','dark'])for(const width of [320,360,390,412]){
 const page=await browser.newPage({viewport:{width,height:800},colorScheme:scheme});
 await page.setContent(html,{waitUntil:'load'});
 const r=await page.evaluate(()=>{const w=document.documentElement.clientWidth;
  const over=[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&(b.right>w+1||b.left<-1)&&!e.closest('table')}).map(e=>e.tagName+'.'+e.className).slice(0,5);
  const small=[...document.querySelectorAll('button,select,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height<44}).map(e=>e.tagName+':'+(e.textContent||e.getAttribute('name'))).slice(0,5);
  return {scroll:document.documentElement.scrollWidth,w,over,small};});
 checks++;
 if(r.scroll>r.w)failures.push(`${scheme} ${width}px: scroll horizontal ${r.scroll}>${r.w}`);
 if(r.over.length)failures.push(`${scheme} ${width}px: desbordan ${r.over.join(', ')}`);
 if(r.small.length)failures.push(`${scheme} ${width}px: objetivos <44px ${r.small.join(', ')}`);
 if(width===320&&scheme==='light')await page.screenshot({path:path.join(out,'eco-320.png'),fullPage:true});
 await page.close();
}
await browser.close();
console.log(`eco mobile layout: ${checks} vistas revisadas; captura en ${path.join(out,'eco-320.png')}`);
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
