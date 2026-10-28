import test from 'node:test';
import assert from 'node:assert/strict';
import {starterPrismaDashboardView} from '../lib/p0/prisma-starter-view.mjs';
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const org='33333333-3333-4333-8333-333333333333';
const chapters=[
 {id:'account-in-risk',status:'published',title:'Cuenta en riesgo',summary:'Decide con evidencia'},
 {id:'advanced',status:'published',title:'Reservado',summary:'No divulgar'},
 {id:'future',status:'draft',title:'Editorial sin publicar',summary:'No divulgar'}
];
const scope={userId:user,organizationId:org,chapterId:'account-in-risk'};
const base={identity:{userId:user,organizationId:org,plan:'starter'},chapters,
 starterChapterId:'account-in-risk',
 stages:[{id:'request',chapterId:'account-in-risk',title:'Solicitud'},{id:'review',chapterId:'account-in-risk',title:'Revisión'},
 {id:'locked',chapterId:'advanced',title:'No divulgable'}],
 completedStageRecords:[],decisionRecords:[],evidenceRecords:[]};
test('Starter uses one executable chapter with truthful zero progress, no locked titles',()=>{
 const view=starterPrismaDashboardView(base);
 assert.equal(view.unlockedChapterId,'account-in-risk');
 assert.equal(view.hiddenChapterCount,1);
 assert.equal(view.evidence.completedStages,0);
 assert.equal(view.evidence.totalStages,2);
 assert.equal(view.evidence.reviewedDecisions,0);
 assert.equal(view.evidence.evidenceEntries,0);
 assert.equal(view.evidence.nextStageTitle,'Solicitud');
 assert.doesNotMatch(JSON.stringify(view),/Reservado|Editorial sin publicar|No divulgable/);
});
test('only reviewed decisions, distinct evidence and authorized current-organization progress count',()=>{
 const view=starterPrismaDashboardView({...base,
  completedStageRecords:[
   {...scope,stageId:'request',status:'completed',completedAt:'2026-10-27T12:00:00Z'},
   {...scope,stageId:'request',status:'completed',completedAt:'2026-10-27T12:00:00Z'},
   {...scope,stageId:'locked',status:'completed',completedAt:'2026-10-27T12:00:00Z'},
   {...scope,userId:other,stageId:'review',status:'completed',completedAt:'2026-10-27T12:00:00Z'},
   {...scope,organizationId:null,stageId:'review',status:'completed',completedAt:'2026-10-27T12:00:00Z'}
  ],
  decisionRecords:[{...scope,id:'d1',reviewed:true},{...scope,id:'d1',reviewed:true},{...scope,id:'d2',reviewed:false},{...scope,userId:other,id:'d3',reviewed:true}],
  evidenceRecords:[
   {...scope,id:'e1',competency:'diagnosis',competencyLabel:'Diagnóstico',observedAt:'2026-10-27T13:00:00Z',review:'reviewed',level:2},
   {...scope,id:'e1',competency:'diagnosis',competencyLabel:'Diagnóstico',observedAt:'2026-10-27T13:00:00Z',review:'reviewed',level:2},
   {...scope,id:'e2',competency:'planning',observedAt:'2026-10-27T14:00:00Z',review:'pending',level:4},
   {...scope,userId:other,id:'e3',competency:'planning',observedAt:'2026-10-27T14:00:00Z',review:'reviewed',level:4}
  ]});
 assert.equal(view.evidence.completedStages,1);
 assert.equal(view.evidence.reviewedDecisions,1);
 assert.equal(view.evidence.evidenceEntries,1);
 assert.deepEqual(view.evidence.strengths,[{key:'diagnosis',title:'Diagnóstico',level:2}]);
 assert.equal(view.evidence.updatedAt,'2026-10-27T13:00:00Z');
});
test('returns no dashboard when first chapter is not actually published',()=>{
 const missing=starterPrismaDashboardView({...base,chapters:chapters.map(c=>({...c,status:c.id==='account-in-risk'?'draft':c.status}))});
 assert.equal(missing,null);
});
test('rejects Free/Pro masquerading as Starter or duplicate chapter ids',()=>{
 assert.throws(()=>starterPrismaDashboardView({...base,identity:{...base.identity,plan:'free'}}));
 assert.throws(()=>starterPrismaDashboardView({...base,chapters:[chapters[0],chapters[0]]}));
 assert.throws(()=>starterPrismaDashboardView({...base,identity:{...base.identity,userId:'invalid'}}));
});

test('future-dated stages and evidence cannot inflate verified Starter progress',()=>{
 const view=starterPrismaDashboardView({...base,
  completedStageRecords:[{...scope,stageId:'request',status:'completed',completedAt:'2099-01-01T00:00:00Z'}],
  evidenceRecords:[{...scope,id:'future1',competency:'planning',observedAt:'2099-01-01T00:00:00Z',review:'reviewed',level:4}]
 });
 assert.equal(view.evidence.completedStages,0);
 assert.equal(view.evidence.evidenceEntries,0);
 assert.equal(view.evidence.updatedAt,null);
});
test('missing or invalid tenant scope is denied rather than treated as personal progress',()=>{
 assert.throws(()=>starterPrismaDashboardView({...base,identity:{userId:user,plan:'starter'}}));
 assert.throws(()=>starterPrismaDashboardView({...base,identity:{userId:user,plan:'starter',organizationId:'invalid'}}));
 const view=starterPrismaDashboardView({...base,identity:{userId:user,plan:'starter',organizationId:null},
  completedStageRecords:[{userId:user,chapterId:'account-in-risk',stageId:'request',status:'completed',completedAt:'2026-10-27T12:00:00Z'}],
  evidenceRecords:[{userId:user,chapterId:'account-in-risk',id:'e1',competency:'diagnosis',observedAt:'2026-10-27T12:00:00Z',review:'reviewed',level:4}]
 });
 assert.equal(view.evidence.completedStages,0);
 assert.equal(view.evidence.evidenceEntries,0);
});
test('duplicate evidence IDs use latest reviewed observation, not input ordering',()=>{
 const newer={...scope,id:'same',competency:'diagnosis',competencyLabel:'Diagnóstico',observedAt:'2026-10-27T14:00:00Z',review:'reviewed',level:3};
 const older={...newer,observedAt:'2026-10-27T12:00:00Z',level:1};
 for(const observations of [[newer,older],[older,newer]]){
  const view=starterPrismaDashboardView({...base,evidenceRecords:observations});
  assert.deepEqual(view.evidence.strengths,[{key:'diagnosis',title:'Diagnóstico',level:3}]);
  assert.equal(view.evidence.evidenceEntries,1);
 }
});

test('unpublished Starter stages never appear as playable next steps or inflate progress',()=>{
 const view=starterPrismaDashboardView({...base,
  stages:[{id:'hidden',chapterId:'account-in-risk',title:'Material en preparación',status:'draft'},
   {id:'request',chapterId:'account-in-risk',title:'Solicitud',status:'published'},
   {id:'review',chapterId:'account-in-risk',title:'Revisión',status:'published'}],
  completedStageRecords:[{...scope,stageId:'hidden',status:'completed',completedAt:'2026-10-27T10:00:00Z'}]
 });
 assert.equal(view.evidence.totalStages,2);
 assert.equal(view.evidence.completedStages,0);
 assert.equal(view.evidence.nextStageTitle,'Solicitud');
 assert.doesNotMatch(JSON.stringify(view),/Material en preparación/);
});
test('Starter has no playable chapter when every stage is still a draft',()=>{
 assert.throws(()=>starterPrismaDashboardView({...base,stages:[
  {id:'future-only',chapterId:'account-in-risk',title:'No visible',status:'draft'}
 ]}),/STARTER_CHAPTER_STAGES_UNAVAILABLE/);
});


test('Starter evidence tie-breaking is deterministic for equivalent UTC timestamp formats and reverse row order',()=>{
 const observations=[
  {...scope,id:'equivalent',competency:'planning',competencyLabel:'Planeación',
   observedAt:'2026-10-27T14:00:00Z',review:'reviewed',level:4},
  {...scope,id:'equivalent',competency:'planning',competencyLabel:'Planeación',
   observedAt:'2026-10-27T14:00:00.000+00:00',review:'reviewed',level:1}
 ];
 for(const evidenceRecords of [observations,[...observations].reverse()]){
  const v=starterPrismaDashboardView({...base,evidenceRecords});
  assert.equal(v.evidence.evidenceEntries,1);
  assert.deepEqual(v.evidence.strengths,[{key:'planning',title:'Planeación',level:1}]);
 }
});
