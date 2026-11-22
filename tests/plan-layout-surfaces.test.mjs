import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {composeLayout} from '../lib/plan-layout-composer.ts';
const src=p=>fs.readFileSync(p,'utf8');
const require=createRequire(import.meta.url);
const T='/teams/11111111-1111-4111-8111-111111111111';
const AUTH=[{title:'x',items:[['Inicio','/inicio',''],['Personas',T+'/people',''],['Asistencia','/asistencia',''],['Time Off','/time-off',''],['Cursos','/courses',''],['Analytics','/analytics','']]}];
const ctx=o=>({session:'resolved',organizationId:'org',plan:null,contract:'verified',role:'owner',entitlements:[],seats:{purchased:5,assigned:5,userHasSeat:true},flags:{},locale:'es-MX',theme:'system',proposedPlansActive:true,...o});
function render(layout,path){
 const exports={};const comp=require('../lib/plan-layout-composer.ts');
 const mock=id=>id==='next/link'?{default:({children,prefetch,...a})=>React.createElement('a',a,children)}:id==='../../lib/plan-layout-composer'?comp:require(id);
 new Function('require','exports',ts.transpileModule(src('app/components/adaptive-context-bar.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(mock,exports);
 return renderToStaticMarkup(React.createElement(exports.default,{layout,path}));
}
test('Inicio shortcuts follow the plan order and adapt by role, same source as the menu',()=>{
 const wf=render(composeLayout(AUTH,ctx({plan:'workforce'})),'/inicio');
 assert.match(wf,/Tus módulos/);
 assert.ok(wf.indexOf('/asistencia')<wf.indexOf(T+'/people'),'Workforce: Asistencia before Personas');
 assert.ok(!wf.includes('/courses'),'not contracted');
 const growthEmp=render(composeLayout(AUTH,ctx({plan:'growth',role:'employee'})),'/inicio');
 assert.ok(growthEmp.includes('/courses')&&!growthEmp.includes('/analytics'),'employee: no Analytics');
 const unverified=render(composeLayout(AUTH,ctx({contract:'unverified'})),'/inicio');
 assert.match(unverified,/role="status"/);assert.ok(!unverified.includes('/asistencia'));
 assert.equal(render(composeLayout(AUTH,ctx({session:'loading'})),'/inicio'),'');
 assert.match(render(composeLayout(AUTH,ctx({plan:'core',locale:'fr'})),'/inicio'),/Vos modules/);
});
test('breadcrumbs only for destinations present in the composed layout',()=>{
 const l=composeLayout(AUTH,ctx({plan:'workforce'}));
 const b=render(l,'/time-off');
 assert.match(b,/<ol>/);assert.match(b,/aria-current="page"/);
 assert.equal(render(l,'/courses'),'','not in layout → no breadcrumb');
});
test('shell renders the bar only with the adaptive flag and never on the platform workspace',()=>{
 const s=src('app/components/vivo-shell.tsx');
 assert.match(s,/const adaptiveLayout=adaptiveNavigation&&currentSpace!=='platform'\?composeLayout/);
 assert.match(s,/\{adaptiveLayout&&<AdaptiveContextBar layout=\{adaptiveLayout\} path=\{path\}\/>\}/);
 assert.match(src('app/adaptive-context-bar-20261121.css'),/var\(--vivo-surface\)/);
 assert.match(src('app/layout.tsx'),/adaptive-context-bar-20261121\.css/);
});
test('Mi plan upgrades: verified 360 plan only, composer-derived, no purchase action',()=>{
 const p=src('app/teams/[organizationId]/mi-plan/page.tsx');
 const block=p.slice(p.indexOf('// Ampliaciones'),p.indexOf('id="ampliar-360"')+400);
 assert.match(block,/owned\.contract!=='verified'\|\|!owned\.plan\|\|!isProposedPlanKey\(owned\.plan\)\)return null/);
 assert.match(block,/composeLayout\(\[\]/);assert.doesNotMatch(block,/checkout|stripe|<form|<button/i);
 const ups=composeLayout([],ctx({plan:'core'})).upgrades;
 assert.deepEqual(ups.map(u=>u.plan),['growth','complete_360']);assert.ok(ups[0].adds.includes('academy'));
});
test('new Mi plan strings are translated in en, pt and fr and registered as sources',()=>{
 const source=new Set(JSON.parse(src('lib/localization/complete-source.json')));
 const strings=['Mi plan y mis módulos','Plan de tu empresa','Módulos activos de tu empresa','Nuevos planes Garciloga 360°','Ampliar tu plan','Simulador de plan recomendado','IVA (16 %)'];
 for(const l of ['en','pt','fr']){const d=JSON.parse(src(`lib/localization/${l}-complete.json`));for(const s of strings){assert.ok(d[s]&&d[s]!==s||s==='Total',`${l}: ${s}`);}}
 for(const s of strings)assert.ok(source.has(s),'source: '+s);
 for(const f of ['proposed-quote.tsx'])assert.match(src('app/teams/[organizationId]/mi-plan/'+f),/<LocalizedContent><section/);
});

test('Screening only appears after verifying release flag and seat entitlement',()=>{
 const layout=src('app/layout.tsx');
 const shell=src('app/components/vivo-shell.tsx');
 assert.match(layout,/screeningEnabled\(\) && selectedPerfOrg/);
 assert.match(layout,/p_entitlement: "screening"/);
 assert.match(layout,/screeningActive=\{screeningActive\}/);
 assert.doesNotMatch(layout,/screeningActive=\{process\.env\.GARCILOGA_SCREENING_BACKGROUND/);
 assert.match(shell,/screening:screeningActive,locale/);
});
