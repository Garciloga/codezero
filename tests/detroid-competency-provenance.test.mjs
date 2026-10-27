import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {LANGUAGE_TAGS} from '../lib/localization/shared.ts';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../lib/localization/competency-provenance.ts';
import {LEVEL_SEMANTICS} from '../lib/competency-matrix.ts';
const require=createRequire(import.meta.url),exports={};
const code=ts.transpileModule(readFileSync('app/components/enterprise/competency-provenance.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
new Function('require','exports',code)(name=>name.endsWith('.css')?{}:name==='../../../lib/localization/shared'?{LANGUAGE_TAGS}:name==='../../../lib/localization/competency-provenance'?{competencyProvenanceCopy,competencyIntelligenceCopy}:name==='../../../lib/competency-matrix'?{LEVEL_SEMANTICS}:require(name),exports);
const now=new Date('2026-10-26T12:00:00Z'),scope={userId:'u',organizationId:'o'};
const row=(id,patch={})=>({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const render=(rows=[],locale='es',path='/competencies')=>renderToStaticMarkup(React.createElement(exports.default,{view:canonicalCompetencyView(rows,scope,null,now),locale,evidencePath:path}));
test('missing evidence stays unknown and never appears as zero out of four',()=>{
 const html=render();assert.ok(html.includes('Sin evidencia suficiente para validar un nivel'));
 assert.ok(!html.includes('0/4'));assert.ok(html.includes('Sin perfil de puesto seleccionado'));
 assert.ok(html.includes('Sin revisión humana registrada'));assert.ok(!html.includes('<a '));
});
test('reviewed observations expose authorized history references and human review time',()=>{
 const html=render([row('a'),row('b'),row('c'),row('foreign',{organization_id:'other'})]);
 assert.ok(html.includes('3/4'));assert.ok(html.includes('href="/competencies#evidence-a"'));
 assert.ok(html.includes('2026-10-01T12:00:00.000Z'));assert.ok(!html.includes('foreign'));
 assert.ok(!html.includes('https://'));assert.ok(html.includes('Señal provisional'));
});
test('pending complex work does not grant a level or fabricated review/source',()=>{
 const html=render(['a','b','c'].map(id=>row(id,{review_source:'self',activity_key:'cs-decision-evidence-v2'})));
 assert.ok(html.includes('Pendiente de revisión'));assert.ok(!html.includes('3/4'));
 assert.ok(!html.includes('#evidence-'));assert.ok(html.includes('Sin revisión humana registrada'));
});
test('four locales render their canonical names and preserve local accessible history links',()=>{
 for(const locale of ['es','en','pt','fr']){
  const t=competencyProvenanceCopy(locale),html=render([row('a')],locale,'');
  assert.ok(html.includes('lang="'+LANGUAGE_TAGS[locale]+'"'));assert.ok(html.includes(t.title));
  assert.ok(html.includes(t.names.communication));assert.ok(html.includes('href="#evidence-a"'));
  assert.equal(Object.keys(t.names).length,10);
 }
});
