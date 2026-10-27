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
import {passportClaim,passportEvolution,passportTimeline} from '../lib/professional-passport.ts';

const require=createRequire(import.meta.url);
function load(path,mocks){
 const exports={},code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',code)(name=>name.endsWith('.css')?{}:mocks[name]??require(name),exports);return exports.default;
}
const History=load('app/components/enterprise/competency-history.tsx',{'../../../lib/localization/shared':{LANGUAGE_TAGS},'../../../lib/localization/competency-provenance':{competencyIntelligenceCopy,competencyProvenanceCopy},'../../../lib/professional-passport':{passportClaim}});
const Recommendations=load('app/components/enterprise/competency-recommendations.tsx',{});
const now=new Date('2026-10-26T12:00:00Z'),scope={userId:'u',organizationId:'o'};
const row=(id,patch={})=>({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});

test('G6 history renders four locales, stages and never certificate language',()=>{
 const rows=[row('a'),row('b'),row('c'),row('s',{review_source:'self',independent_key:'a',observed_at:'2026-10-02T12:00:00Z'})];
 for(const locale of ['es','en','pt','fr']){
  const t=competencyIntelligenceCopy(locale).history;
  const html=renderToStaticMarkup(React.createElement(History,{locale,view:canonicalCompetencyView(rows,scope,null,now),timeline:passportTimeline(rows,now),evolution:passportEvolution(rows,scope,null,now)}));
  assert.ok(html.includes('lang="'+LANGUAGE_TAGS[locale]+'"'));assert.ok(html.includes(t.stages.reviewed));assert.ok(html.includes(t.superseded));
  assert.ok(html.includes(t.claims.validated));assert.ok(html.includes(t.noLevel));assert.ok(!html.includes('<a '),'no public links');
 }
 const empty=renderToStaticMarkup(React.createElement(History,{locale:'es',view:canonicalCompetencyView([],scope,null,now),timeline:[],evolution:passportEvolution([],scope,null,now)}));
 assert.ok(empty.includes(competencyIntelligenceCopy('es').history.empty));assert.ok(!empty.includes('0/4'));
});
test('G2 recommendation cards explain reasons and offer dismiss/snooze without assignment wording',()=>{
 for(const locale of ['es','en','pt','fr']){
  const copy=competencyIntelligenceCopy(locale).recommendations;
  const html=renderToStaticMarkup(React.createElement(Recommendations,{lang:LANGUAGE_TAGS[locale],copy,storageKey:'k',items:[{id:'r1',title:'Unidad',href:'/role-training?activity=x',competencyName:'X',reasonCodes:['insufficient_evidence_for_target'],uncertainty:'insufficient',requiresReview:true,languageNotice:locale!=='es'}]}));
  assert.ok(html.includes(copy.reasons.insufficient_evidence_for_target));assert.ok(html.includes(copy.dismiss));assert.ok(html.includes(copy.snooze));
  assert.ok(html.includes(copy.localOnly));assert.ok(html.includes('href="/role-training?activity=x"'));
 }
 const none=renderToStaticMarkup(React.createElement(Recommendations,{lang:'es',copy:competencyIntelligenceCopy('es').recommendations,storageKey:'k',items:[]}));
 assert.ok(none.includes(competencyIntelligenceCopy('es').recommendations.empty));
});
test('existing passport and competency surfaces are extended, not recreated (regression)',()=>{
 const passport=readFileSync('app/pasaporte/page.tsx','utf8'),competencies=readFileSync('app/competencies/page.tsx','utf8');
 for(const kept of ['passportStatus(skill.level,skill.count)','/portfolio','/certificates','Proyectos con revisión humana','<CompetencyProvenance','no mostramos este fallo como progreso cero'])assert.ok(passport.includes(kept),kept);
 assert.ok(passport.includes('<CompetencyHistory'));
 for(const kept of ['<CompetencyProvenance','<SkillsUniverse','<CompetencyPanel','SkillBars'])assert.ok(competencies.includes(kept),kept);
 assert.ok(competencies.includes('readOwnRecommendations(training,account.user.id,org,locale).catch(()=>null)'));
 assert.ok(!/createAdminSupabase/.test(readFileSync('lib/learning-recommendations-reader.ts','utf8')));
});
test('G6 transferable section renders four locales, links to the existing career map and hides when empty',async()=>{
 const {relatedPositions}=await import('../lib/competency-registry.ts');
 const {DEFAULT_JOB_PROFILES}=await import('../lib/competency-matrix.ts');
 const Transfer=load('app/components/enterprise/competency-transfer.tsx',{'../../../lib/localization/shared':{LANGUAGE_TAGS},'../../../lib/localization/competency-provenance':{competencyIntelligenceCopy,competencyProvenanceCopy}});
 const cs=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
 const related=relatedPositions(cs,DEFAULT_JOB_PROFILES,canonicalCompetencyView([],scope,cs,now));
 for(const locale of ['es','en','pt','fr']){
  const t=competencyIntelligenceCopy(locale).transfer,html=renderToStaticMarkup(React.createElement(Transfer,{locale,related,titles:{},hrefFor:k=>'/role-training/career-map?position='+k}));
  assert.ok(html.includes(t.intro));assert.ok(html.includes(t.states.no_validated_evidence));assert.ok(html.includes('/role-training/career-map?position='));
 }
 assert.equal(renderToStaticMarkup(React.createElement(Transfer,{locale:'es',related:[],titles:{},hrefFor:()=>''})),'');
 assert.ok(readFileSync('app/pasaporte/page.tsx','utf8').includes('<CompetencyTransfer'));
});
