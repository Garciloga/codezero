import {mkdirSync,writeFileSync} from 'node:fs';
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
const report={id:'nara-v23-preview',cases:cases.map(([name,request])=>({name,result:decide(request)})),productionApproved:false};
const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-decision-v23.json',dir),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report,null,2));
