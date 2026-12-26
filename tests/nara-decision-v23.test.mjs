import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
import {createDecisionEngine} from '../scripts/lib/nara-decision-v23.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root));
const v9=JSON.parse(load('docs/nara/reasoning-v9-candidate.json')),b=load('docs/nara/answers-v11-candidate.json'),a=JSON.parse(b),index=JSON.parse(load('docs/nara/v12-index-comparison.json')),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,v9,a,index,sha),plan=createPlanner(model,GOALS),decide=createDecisionEngine(plan,GOALS.map(g=>g.id));

const cases=[
  [
    "shared capacity",
    {
      "goals": [
        "bulk_import",
        "rehire"
      ],
      "assumptions": {
        "licenseAvailable": false
      },
      "protectedKeys": []
    },
    "conditional_recommendation",
    1,
    2
  ],
  [
    "protected capacity",
    {
      "goals": [
        "bulk_import",
        "rehire"
      ],
      "assumptions": {
        "licenseAvailable": false
      },
      "protectedKeys": [
        "licenseAvailable"
      ]
    },
    "no_unconflicted_candidate",
    1,
    0
  ],
  [
    "capacity unknown",
    {
      "goals": [
        "bulk_import",
        "rehire"
      ],
      "assumptions": {},
      "protectedKeys": []
    },
    "no_documented_alternative",
    0,
    0
  ],
  [
    "already available",
    {
      "goals": [
        "bulk_import"
      ],
      "assumptions": {
        "licenseAvailable": true
      },
      "protectedKeys": []
    },
    "no_documented_alternative",
    0,
    0
  ],
  [
    "equal alternatives",
    {
      "goals": [
        "bulk_import",
        "bulk_offboarding"
      ],
      "assumptions": {
        "licenseAvailable": false,
        "bulkOffboarding": true,
        "openShift": true
      },
      "protectedKeys": []
    },
    "tied_candidates_require_human_choice",
    2,
    0
  ],
  [
    "shared improvement ranks first",
    {
      "goals": [
        "bulk_import",
        "rehire",
        "bulk_offboarding"
      ],
      "assumptions": {
        "licenseAvailable": false,
        "bulkOffboarding": true,
        "openShift": true
      },
      "protectedKeys": []
    },
    "conditional_recommendation",
    2,
    2
  ],
  [
    "missing role defers",
    {
      "goals": [
        "bulk_import",
        "switch_classic"
      ],
      "assumptions": {
        "licenseAvailable": false,
        "pocketAssigned": true
      },
      "protectedKeys": []
    },
    "no_unconflicted_candidate",
    1,
    0
  ],
  [
    "no role bypass",
    {
      "goals": [
        "switch_classic"
      ],
      "assumptions": {
        "pocketAssigned": true,
        "employeeRole": true
      },
      "protectedKeys": []
    },
    "no_documented_alternative",
    0,
    0
  ],
  [
    "signature effect",
    {
      "goals": [
        "signature_receipt"
      ],
      "assumptions": {
        "signatureDocumentCompleted": true
      },
      "protectedKeys": []
    },
    "no_documented_alternative",
    0,
    0
  ],
  [
    "center",
    {
      "goals": [
        "center_presence"
      ],
      "assumptions": {
        "requireCenterPresence": true,
        "centerPresenceShieldActive": false
      },
      "protectedKeys": []
    },
    "conditional_recommendation",
    1,
    1
  ],
  [
    "review chain",
    {
      "goals": [
        "provisional_review"
      ],
      "assumptions": {
        "entryWithoutValidatedPresence": true,
        "connectionFailed": true
      },
      "protectedKeys": []
    },
    "no_documented_alternative",
    0,
    0
  ],
  [
    "protected unrelated",
    {
      "goals": [
        "bulk_import",
        "signature_receipt"
      ],
      "assumptions": {
        "licenseAvailable": false,
        "signatureDocumentCompleted": true
      },
      "protectedKeys": [
        "signatureDocumentCompleted"
      ]
    },
    "conditional_recommendation",
    1,
    1
  ]
];
const req=(goals,assumptions,protectedKeys=[])=>({goals,assumptions,protectedKeys});
for(const [name,x,status,count,gains] of cases)test(name,()=>{const r=decide(x);assert.equal(r.status,status);assert.equal(r.options.length,count);assert.equal(r.preferred?r.options.find(o=>o.change.key===r.preferred.key).improved.length:0,gains);});
test('synthetic tradeoff',()=>{const synthetic=(goal,input)=>goal==='signature_receipt'?plan(goal,{...input,signatureDocumentCompleted:!input.licenseAvailable}):plan(goal,input);const r=createDecisionEngine(synthetic,['bulk_import','signature_receipt'])(req(['bulk_import','signature_receipt'],{licenseAvailable:false}));assert.equal(r.status,'no_unconflicted_candidate');assert.ok(r.options[0].worsened.includes('signature_receipt'));});
test('dedup',()=>assert.equal(decide(cases[0][1]).options[0].originGoals.length,2));
test('no actions or guarantee',()=>{for(const [,x] of cases){const r=decide(x);assert.deepEqual(r.actions,[]);assert.equal(r.productionApproved,false);assert.equal(r.goalCompletionGuaranteed,false);assert.equal(r.permissionDecision,null);assert.equal(r.requiresLiveSourceCheck,true);assert.equal(r.requiresIndependentReview,true);}});
test('no mutation',()=>{const x=req(['bulk_import'],{licenseAvailable:false});decide(x);assert.equal(x.assumptions.licenseAvailable,false);});
for(const [name,fn] of [['duplicate goal',()=>decide(req(['bulk_import','bulk_import'],{}))],['unknown goal',()=>decide(req(['bad'],{}))],['bad protected key',()=>decide(req(['bulk_import'],{},['licenseAvailable']))],['invalid assumption',()=>decide(req(['bulk_import'],{licenseAvailable:'false'}))],['unknown input',()=>decide(req(['bulk_import'],{bad:true}))],['unsafe planner',()=>createDecisionEngine((g,x)=>({...plan(g,x),productionApproved:true}),['bulk_import'])(req(['bulk_import'],{licenseAvailable:false}))],['invalid alternative',()=>createDecisionEngine((g,x)=>{const r=plan(g,x);return {...r,alternatives:r.alternatives.map(a=>({...a,classification:'execute'}))}},['bulk_import'])(req(['bulk_import'],{licenseAvailable:false}))]])test(name,()=>assert.throws(fn));
