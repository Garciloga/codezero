import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root));
const v9=JSON.parse(load('docs/nara/reasoning-v9-candidate.json')),b=load('docs/nara/answers-v11-candidate.json'),a=JSON.parse(b),index=JSON.parse(load('docs/nara/v12-index-comparison.json')),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,v9,a,index,sha),plan=createPlanner(model,GOALS);

const cases=[
  [
    "import blocked",
    "bulk_import",
    {
      "licenseAvailable": false
    },
    "modeled_blocker_present",
    1,
    0
  ],
  [
    "import capacity available",
    "bulk_import",
    {
      "licenseAvailable": true
    },
    "modeled_blocker_not_established",
    0,
    0
  ],
  [
    "import unknown",
    "bulk_import",
    {},
    "more_information_required",
    0,
    1
  ],
  [
    "rehire blocked",
    "rehire",
    {
      "licenseAvailable": false
    },
    "modeled_blocker_present",
    1,
    0
  ],
  [
    "bulk blocked",
    "bulk_offboarding",
    {
      "bulkOffboarding": true,
      "openShift": true
    },
    "modeled_blocker_present",
    1,
    0
  ],
  [
    "bulk unknown",
    "bulk_offboarding",
    {
      "bulkOffboarding": true
    },
    "more_information_required",
    0,
    1
  ],
  [
    "bulk condition not met",
    "bulk_offboarding",
    {
      "bulkOffboarding": true,
      "openShift": false
    },
    "modeled_blocker_not_established",
    0,
    0
  ],
  [
    "center blocked",
    "center_presence",
    {
      "requireCenterPresence": true,
      "centerPresenceShieldActive": false
    },
    "modeled_blocker_present",
    1,
    0
  ],
  [
    "center unknown",
    "center_presence",
    {
      "requireCenterPresence": true
    },
    "more_information_required",
    0,
    1
  ],
  [
    "pocket no bypass",
    "switch_classic",
    {
      "pocketAssigned": true,
      "employeeRole": true
    },
    "modeled_blocker_present",
    0,
    0
  ],
  [
    "pocket role unknown",
    "switch_classic",
    {
      "pocketAssigned": true
    },
    "more_information_required",
    0,
    1
  ],
  [
    "receipt completed",
    "signature_receipt",
    {
      "signatureDocumentCompleted": true
    },
    "documented_effect_conditional",
    0,
    0
  ],
  [
    "receipt incomplete",
    "signature_receipt",
    {
      "signatureDocumentCompleted": false
    },
    "documented_effect_not_established",
    0,
    0
  ],
  [
    "receipt unknown",
    "signature_receipt",
    {},
    "more_information_required",
    0,
    1
  ],
  [
    "review chain",
    "provisional_review",
    {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": true
    },
    "documented_effect_conditional",
    0,
    0
  ],
  [
    "review incomplete",
    "provisional_review",
    {
      "connectionFailed": true
    },
    "more_information_required",
    0,
    1
  ],
  [
    "review condition not met",
    "provisional_review",
    {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": false
    },
    "documented_effect_not_established",
    0,
    0
  ]
];
for(const [name,goal,input,status,alts,missing] of cases)test(name,()=>{const r=plan(goal,input);assert.equal(r.status,status);assert.equal(r.alternatives.length,alts);assert.equal(r.requiredChecks.length,missing);});
for(const [name,fn] of [['unknown goal',()=>plan('unknown',{})],['injected outcome',()=>plan('provisional_review',{provisional_entry:true})],['wrong type',()=>plan('bulk_import',{licenseAvailable:'false'})],['unapproved model',()=>createPlanner({...model,productionApproved:true},GOALS)],['invalid alternative',()=>createPlanner(model,[{...GOALS[0],alternatives:[{key:'licenseAvailable',value:false,check:'bad'}]}])],['cycle or unordered',()=>createPlanner({...model,edges:[...model.edges].reverse()},GOALS)]])test(name,()=>assert.throws(fn));
test('boundary invariants',()=>{for(const [,goal,input] of cases){const r=plan(goal,input);assert.equal(r.productionApproved,false);assert.equal(r.goalCompletionGuaranteed,false);assert.equal(r.permissionDecision,null);assert.equal(r.requiresIndependentReview,true);assert.equal(r.requiresLiveSourceCheck,true);assert.deepEqual(r.actions,[]);assert.ok(r.alternatives.every(a=>!a.goalCompletionGuaranteed));}});
test('chain trace',()=>assert.equal(plan('provisional_review',{entryWithoutValidatedPresence:true,connectionFailed:true}).trace.length,2));
test('alternative does not mutate assumptions',()=>{const x={licenseAvailable:false};plan('bulk_import',x);assert.equal(x.licenseAvailable,false);});
