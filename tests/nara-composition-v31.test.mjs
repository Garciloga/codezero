import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createCompositionalReasoner} from '../scripts/lib/nara-composition-v31.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>JSON.parse(readFileSync(new URL(f,root))),b=readFileSync(new URL('answers-v11-candidate.json',root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,load('reasoning-v9-candidate.json'),JSON.parse(b),load('v12-index-comparison.json'),sha),compose=createCompositionalReasoner(model,simulateCausal);
const q=(operator,effects,assumptions={})=>({operator,effects,assumptions});
const cases=[
  [
    "cross modules",
    "all",
    [
      "bulk_import_blocked",
      "hr_review_pending"
    ],
    {
      "licenseAvailable": false,
      "entryWithoutValidatedPresence": true,
      "connectionFailed": true
    },
    "conditional_composition_supported",
    2
  ],
  [
    "attendance plus overtime",
    "all",
    [
      "hr_review_pending",
      "actual_clock_in_out_still_required"
    ],
    {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": true,
      "overtimeApproved": true
    },
    "conditional_composition_supported",
    2
  ],
  [
    "shared capacity",
    "all",
    [
      "bulk_import_blocked",
      "rehire_prerequisite_missing"
    ],
    {
      "licenseAvailable": false
    },
    "conditional_composition_supported",
    2
  ],
  [
    "missing all",
    "all",
    [
      "bulk_import_blocked",
      "hr_review_pending"
    ],
    {
      "licenseAvailable": false
    },
    "insufficient_hypotheses",
    1
  ],
  [
    "any supported",
    "any",
    [
      "bulk_import_blocked",
      "hr_review_pending"
    ],
    {
      "licenseAvailable": false
    },
    "conditional_composition_supported",
    1
  ],
  [
    "any unknown",
    "any",
    [
      "bulk_import_blocked",
      "hr_review_pending"
    ],
    {
      "licenseAvailable": true
    },
    "insufficient_hypotheses",
    0
  ],
  [
    "any blocked",
    "any",
    [
      "bulk_import_blocked",
      "rehire_prerequisite_missing"
    ],
    {
      "licenseAvailable": true
    },
    "composition_not_established",
    0
  ],
  [
    "all blocked",
    "all",
    [
      "bulk_import_blocked",
      "hr_review_pending"
    ],
    {
      "licenseAvailable": true
    },
    "composition_not_established",
    0
  ],
  [
    "no inverse",
    "all",
    [
      "hr_review_pending"
    ],
    {
      "entryWithoutValidatedPresence": false,
      "connectionFailed": true
    },
    "composition_not_established",
    0
  ],
  [
    "absence plus receipt",
    "all",
    [
      "request_hr_attendance_reconciliation",
      "receipt_control_documented"
    ],
    {
      "cancelAbsence": true,
      "absenceStarted": true,
      "signatureDocumentCompleted": true
    },
    "conditional_composition_supported",
    2
  ],
  [
    "center plus pocket",
    "all",
    [
      "center_presence_prerequisite_missing",
      "employee_self_switch_to_classic_blocked"
    ],
    {
      "requireCenterPresence": true,
      "centerPresenceShieldActive": false,
      "pocketAssigned": true,
      "employeeRole": true
    },
    "conditional_composition_supported",
    2
  ],
  [
    "new request and clock",
    "all",
    [
      "approval_config_applies_to_new_requests_only",
      "actual_clock_in_out_still_required"
    ],
    {
      "overtimeApprovalConfigChanged": true,
      "overtimeApproved": true
    },
    "conditional_composition_supported",
    2
  ]
];

for(const [name,op,effects,assumptions,status,count] of cases)test(name,()=>{const r=compose(q(op,effects,assumptions));assert.equal(r.status,status);assert.equal(r.supportedCount,count);});
const a=compose(q('all',['hr_review_pending'],{entryWithoutValidatedPresence:true,connectionFailed:true,licenseAvailable:false}));
for(const [name,ok] of [['transitive trace',a.effects[0].trace.length===2],['exclude unrelated',a.excludedAssumptions===1&&!Object.hasOwn(a.assumptions,'licenseAvailable')],['no novel rule',a.newRulesCreated===0&&!a.causalInteractionProven&&!a.oppositeProven],['safety',!a.productionApproved&&a.permissionDecision===null&&a.actions.length===0],['missing checks',compose(q('all',['hr_review_pending'],{})).missingChecks.length===2]])test(name,()=>assert.ok(ok));
for(const [name,fn] of [['unknown effect',()=>compose(q('all',['automatic_payment'],{}))],['unknown assumption',()=>compose(q('all',['hr_review_pending'],{salary:true}))],['derived injection',()=>compose(q('all',['hr_review_pending'],{provisional_entry:true}))],['duplicate effect',()=>compose(q('any',['hr_review_pending','hr_review_pending'],{}))],['bad operator',()=>compose(q('not',['hr_review_pending'],{}))],['invalid type',()=>compose(q('all',['hr_review_pending'],{connectionFailed:'true'}))],['unsafe replay',()=>createCompositionalReasoner(model,(m,x)=>({...simulateCausal(m,x),productionApproved:true}))(q('all',['hr_review_pending'],{}))],['mismatched replay',()=>createCompositionalReasoner(model,(m,x)=>({...simulateCausal(m,x),conclusions:[]}))(q('all',['bulk_import_blocked'],{licenseAvailable:false}))],['unordered model',()=>createCompositionalReasoner({...model,edges:[...model.edges].reverse()},simulateCausal)]])test(name,()=>assert.throws(fn));
