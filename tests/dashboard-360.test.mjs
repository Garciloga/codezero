import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWidgetLayout,moveWidget,widgetStorageKey} from '../lib/dashboard-widgets.ts';
import {dashboardAvailability,dashboardRetryHref} from '../lib/dashboard-availability.ts';
import {learningDashboardSnapshot,courseDashboardSnapshot} from '../lib/dashboard-learning.ts';
import {POSITION_PROGRAMS} from '../lib/position-curriculum.ts';
const ids=['academic','charts','priorities'];
test('widget restoration rejects stale, duplicate and unknown IDs and never persists content',()=>{
 const layout=parseWidgetLayout({order:['charts','charts','foreign','__proto__'],hidden:['private','charts','charts'],metrics:{secret:1}},ids);
 assert.deepEqual(layout,{order:['charts','academic','priorities'],hidden:['charts']});
 for(const invalid of [null,[],true,'bad'])assert.deepEqual(parseWidgetLayout(invalid,ids),{order:ids,hidden:[]});
 assert.notEqual(widgetStorageKey('a','org-a:company'),widgetStorageKey('b','org-a:company'));assert.notEqual(widgetStorageKey('a','org-a:company'),widgetStorageKey('a','org-b:company'));
});
test('reordering changes DOM input order and preserves hidden choices without mutating the input',()=>{
 const before={order:[...ids],hidden:['charts']};assert.deepEqual(moveWidget(before,'charts',-1),{order:['charts','academic','priorities'],hidden:['charts']});assert.deepEqual(before,{order:ids,hidden:['charts']});assert.deepEqual(moveWidget(before,'academic',-1),before);assert.deepEqual(moveWidget(before,'missing',1),before);
});
test('unavailable source dependencies do not become empty goals, zero progress or an empty team',()=>{
 assert.deepEqual(dashboardAvailability([]),{progress:true,evidence:true,goals:true,teams:true});
 assert.deepEqual(dashboardAvailability(['members']),{progress:false,evidence:false,goals:false,teams:false});
 assert.deepEqual(dashboardAvailability(['history']),{progress:true,evidence:false,goals:false,teams:true});
 assert.deepEqual(dashboardAvailability(['results']),{progress:false,evidence:true,goals:true,teams:true});
 const url=new URL(dashboardRetryHref('empresa',{team:'a&b',period:'90',program:'project_manager',competency:'data'}),'https://example.invalid');assert.equal(url.pathname,'/inicio');assert.equal(url.searchParams.get('vista'),'empresa');assert.equal(url.searchParams.get('equipo'),'a&b');assert.equal(url.searchParams.get('periodo'),'90');
});
const p=POSITION_PROGRAMS.customer_success,now=Date.parse('2026-10-24T12:00:00Z');
const submission=(id,key,created_at='2026-10-23T12:00:00Z')=>({id,key,created_at});
test('academic snapshot does not count submission as exam or project approval and uses only the selected route',()=>{
 const project=p.projects[0],lesson=p.lessons[0];const progress={passed:new Set([1,99]),projects:new Set()};
 const s=learningDashboardSnapshot(p,progress,[submission('s1',project.key),submission('s2',lesson.key),submission('s3',POSITION_PROGRAMS.onboarding.lessons[0].key),submission('future',lesson.key,'2099-01-01'),submission('bad',lesson.key,'bad')],[],'es',null,now);
 assert.deepEqual(s.exams,{completed:1,total:15});assert.deepEqual(s.projects,{completed:0,total:2,pending:1});assert.equal(s.recent.length,2);assert.ok(s.recent.every(r=>new URL(r.href,'https://example.invalid').searchParams.get('position')==='customer_success'));assert.ok(!JSON.stringify(s).includes('correct'));
 assert.equal(learningDashboardSnapshot(p,null,[],[],'es',null,now),null);
});
test('latest human review and organization control pending project counts',()=>{
 const key=p.projects[0].key,progress={passed:new Set(),projects:new Set()};const records=[submission('new',key),submission('old',key,'2026-10-01')];
 const review={submission_id:'new',review_source:'manager',organization_id:'org'};
 assert.equal(learningDashboardSnapshot(p,progress,records,[review],'es','org',now).projects.pending,0);
 assert.equal(learningDashboardSnapshot(p,progress,records,[review],'es','other',now).projects.pending,1);
 assert.equal(learningDashboardSnapshot(p,{...progress,projects:new Set([8])},records,[],'es','org',now).projects.pending,0);
});
const content={title:'Curso local',summary:'Contenido sintético',audience:'QA',modules:[{title:'Módulo',lessons:[{title:'A',minutes:2,body:'A'},{title:'B',minutes:2,body:'B'}]}],prerequisites:[{module:0,lesson:1,requires:[{module:0,lesson:0}]}]};
const courses=[{slug:'curso-local',versionId:'v1',content}];
test('course summary separates active, fully read and unknown sources and excludes stale versions and prerequisites',()=>{
 const read=(version_id,module_index,lesson_index)=>({version_id,module_index,lesson_index});
 assert.equal(courseDashboardSnapshot(courses,null).status,'unavailable');assert.equal(courseDashboardSnapshot(null,[]).available,null);
 const zero=courseDashboardSnapshot(courses,[read('old',0,0),read('v1',0,1)]);assert.equal(zero.active,0);assert.equal(zero.completed,0);
 const active=courseDashboardSnapshot(courses,[read('v1',0,0)]);assert.equal(active.active,1);assert.equal(active.courses[0].percent,50);
 const done=courseDashboardSnapshot(courses,[read('v1',0,0),read('v1',0,1)]);assert.equal(done.completed,1);assert.equal(done.active,0);
 assert.equal(courseDashboardSnapshot([],[]).available,0);
});

import fs from 'node:fs';
import {DASHBOARD_WIDGET_LABELS} from '../lib/localization/dashboard-widget-labels.ts';
test('widget metadata and move controls have registered translations in every client locale',()=>{
 for(const lang of ['en','pt','fr']){const d=JSON.parse(fs.readFileSync(`lib/localization/${lang}-complete.json`));for(const text of Object.values(DASHBOARD_WIDGET_LABELS))assert.ok(d[text]?.trim(),lang+': '+text);}
 const sections=fs.readFileSync('scripts/localization-sections.mjs','utf8');assert.match(sections,/Object.values\(DASHBOARD_WIDGET_LABELS\)/);
});

import {dashboardCompetencySummary} from '../lib/dashboard-learning.ts';
test('dashboard totals include more than the top-three suggestions and never treat missing evidence as a measured gap',()=>{
 const rows=Array.from({length:7},(_,i)=>({name:'Competencia '+i,level:3,expected:4,count:3}));
 const summary=dashboardCompetencySummary([...rows,{name:'Sin evidencia',level:0,expected:4,count:2},{name:'Sin perfil',level:0,expected:null,count:4}]);assert.equal(summary.strengths.length,7);assert.equal(summary.gaps.length,7);assert.equal(dashboardCompetencySummary(null),null);assert.deepEqual(dashboardCompetencySummary([]),{strengths:[],gaps:[]});
});
