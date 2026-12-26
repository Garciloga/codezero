import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {journey} from '../lib/detroid/retrospective.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';

const require=createRequire(import.meta.url),exports={};
const source=fs.readFileSync(new URL('../app/components/detroid-journey.tsx',import.meta.url),'utf8');
new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>name.endsWith('.css')?{}:require(name),exports);
const labels={title:'Mi recorrido',simulated:'Empresa simulada',current:'Decisión actual',visited:'Recorrida',completed:'Finalizado',zoomIn:'Acercar',zoomOut:'Alejar',fit:'Ajustar vista',back:'Volver a la decisión actual',details:'Detalle',reason:'Justificación',confidence:'Seguridad declarada',guided:'Con ayuda',independent:'Sin ayuda',metrics:'Indicadores simulados: antes → después',cause:'Consecuencia observada de la decisión',known:'Opciones disponibles ahora',empty:'Todavía no hay decisiones registradas.',text:'Recorrido en texto',legend:'Solo se muestran decisiones recorridas y el punto actual.',review:'Este recorrido requiere revisión.',metricNames:{trust:'Confianza',capacity:'Capacidad',budget:'Presupuesto',risk:'Riesgo'},unknownMetric:'Indicador'};
const cmd=(node,choice)=>({node,choice,requestId:node,reason:'Revisé los hechos y las alternativas.',confidence:70,assistance:'independent'});
const render=(commands=[],overrides={})=>renderToStaticMarkup(React.createElement(exports.default,{journey:journey(FIRST_CHAPTER,commands),company:'Horizonte',labels,lang:'es',...overrides}));

test('renders authorized projection with keyboard controls, step state and text alternative',()=>{
 const html=render([cmd('request','promise')]);
 for(const text of ['Empresa simulada','Horizonte','Acercar','Alejar','Ajustar vista','Recorrido en texto','aria-current="step"','aria-controls=','aria-pressed=','tabindex="0"'])assert.ok(html.includes(text),text);
 for(const hidden of ['El uso cayó','Soporte necesita','Llegó la revisión','Cierre: explica'])assert.ok(!html.includes(hidden));
 assert.match(html,/<details><summary>Recorrido en texto<\/summary><ol>/);
 assert.match(html,/<button type="button"/);
});
test('escapes company names and decision reasoning as text',()=>{
 const html=render([cmd('request','promise')],{company:'<img src=x onerror=alert(1)>'});
 assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img'));
 const path=journey(FIRST_CHAPTER,[cmd('request','promise')]);path.nodes[0].decision.reason='<script>alert(1)</script>';
 assert.ok(!render([], {journey:path}).includes('<script>'));
});
test('locale and copy are supplied by parent without importing server scenarios into component',()=>{
 const html=render([],{lang:'en',labels:{...labels,title:'My journey',text:'Text journey',simulated:'Simulated company'}});
 assert.match(html,/lang="en"/);assert.ok(html.includes('My journey'));assert.ok(html.includes('Simulated company'));
 assert.doesNotMatch(source,/import\s+(?!type).*from.*(?:engine|campaign|attempt-service)/);
});
test('completed state distinguishes simulation and review from certification',()=>{
 const html=render([cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')]);
 assert.ok(html.includes(labels.review));assert.ok(html.includes(labels.completed));
 assert.ok(!html.includes(labels.known));
});
