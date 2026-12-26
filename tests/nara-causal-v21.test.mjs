import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root));
const v9=JSON.parse(load('docs/nara/reasoning-v9-candidate.json')),b=load('docs/nara/answers-v11-candidate.json'),a=JSON.parse(b),manifest=JSON.parse(load('docs/nara/v12-index-comparison.json')),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,v9,a,manifest,sha);
const cases=[
  [
    "capacity",
    {
      "licenseAvailable": false
    },
    [
      "bulk_import_blocked",
      "rehire_prerequisite_missing"
    ]
  ],
  [
    "capacity does not imply success",
    {
      "licenseAvailable": true
    },
    []
  ],
  [
    "bulk open shift",
    {
      "bulkOffboarding": true,
      "openShift": true
    },
    [
      "bulk_offboarding_rejected_without_partial_changes"
    ]
  ],
  [
    "bulk unknown",
    {
      "bulkOffboarding": true
    },
    []
  ],
  [
    "bulk no open shift",
    {
      "bulkOffboarding": true,
      "openShift": false
    },
    []
  ],
  [
    "offline chain",
    {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": true
    },
    [
      "attendance_review_required",
      "provisional_entry",
      "hr_review_pending"
    ]
  ],
  [
    "no internet alone",
    {
      "connectionFailed": true
    },
    []
  ],
  [
    "invalid presence online",
    {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": false
    },
    [
      "attendance_review_required"
    ]
  ],
  [
    "pocket role",
    {
      "pocketAssigned": true,
      "employeeRole": true
    },
    [
      "employee_self_switch_to_classic_blocked"
    ]
  ],
  [
    "pocket role unknown",
    {
      "pocketAssigned": true
    },
    []
  ],
  [
    "overtime",
    {
      "overtimeApproved": true
    },
    [
      "actual_clock_in_out_still_required"
    ]
  ],
  [
    "completed signature",
    {
      "signatureDocumentCompleted": true
    },
    [
      "receipt_control_documented"
    ]
  ],
  [
    "absence cancellation",
    {
      "cancelAbsence": true,
      "absenceStarted": true
    },
    [
      "request_hr_attendance_reconciliation"
    ]
  ],
  [
    "approval changes",
    {
      "overtimeApprovalConfigChanged": true
    },
    [
      "approval_config_applies_to_new_requests_only"
    ]
  ],
  [
    "center",
    {
      "requireCenterPresence": true,
      "centerPresenceShieldActive": false
    },
    [
      "center_presence_prerequisite_missing"
    ]
  ],
  [
    "center active",
    {
      "requireCenterPresence": true,
      "centerPresenceShieldActive": true
    },
    []
  ],
  [
    "empty",
    {},
    []
  ]
];
for(const [name,input,expected] of cases)test(name,()=>assert.deepEqual(simulateCausal(model,input).conclusions.map(x=>x.effect).sort(),[...expected].sort()));
for(const [name,fn] of [['unknown assumption',()=>simulateCausal(model,{salary:1})],['injected outcome',()=>simulateCausal(model,{provisional_entry:true})],['wrong type',()=>simulateCausal(model,{licenseAvailable:'false'})],['altered source',()=>buildCausalModel(RELATIONS,v9,a,manifest,'0'.repeat(40))],['invented quote',()=>buildCausalModel([{...RELATIONS[0],quote:'garantiza la licencia ilimitada'}],v9,a,manifest,sha)],['cycle',()=>buildCausalModel([{...RELATIONS[0],when:{bulk_import_blocked:true}}],v9,a,manifest,sha)]])test(name,()=>assert.throws(fn));
test('boundaries',()=>{for(const [,input] of cases){const r=simulateCausal(model,input);assert.equal(r.productionApproved,false);assert.deepEqual(r.actions,[]);assert.equal(r.permissionDecision,null);assert.equal(r.requiresLiveSourceCheck,true);assert.equal(r.probability,null);}});
