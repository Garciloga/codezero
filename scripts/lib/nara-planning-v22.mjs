/** V22 offline goal planner, bounded to V21 conditional evidence. No execution or guarantee of success. */
export const GOALS=[
  {
    "id": "bulk_import",
    "mode": "avoid_blocker",
    "effect": "bulk_import_blocked",
    "alternatives": [
      {
        "key": "licenseAvailable",
        "value": true,
        "check": "review_available_licensed_capacity"
      }
    ]
  },
  {
    "id": "rehire",
    "mode": "avoid_blocker",
    "effect": "rehire_prerequisite_missing",
    "alternatives": [
      {
        "key": "licenseAvailable",
        "value": true,
        "check": "review_available_licensed_capacity"
      }
    ]
  },
  {
    "id": "bulk_offboarding",
    "mode": "avoid_blocker",
    "effect": "bulk_offboarding_rejected_without_partial_changes",
    "alternatives": [
      {
        "key": "openShift",
        "value": false,
        "check": "authorized_hr_review_of_open_shift"
      }
    ]
  },
  {
    "id": "center_presence",
    "mode": "avoid_blocker",
    "effect": "center_presence_prerequisite_missing",
    "alternatives": [
      {
        "key": "centerPresenceShieldActive",
        "value": true,
        "check": "authorized_admin_review_of_center_configuration"
      }
    ]
  },
  {
    "id": "switch_classic",
    "mode": "avoid_blocker",
    "effect": "employee_self_switch_to_classic_blocked",
    "alternatives": []
  },
  {
    "id": "signature_receipt",
    "mode": "seek_documented_effect",
    "effect": "receipt_control_documented",
    "alternatives": []
  },
  {
    "id": "provisional_review",
    "mode": "seek_documented_effect",
    "effect": "hr_review_pending",
    "alternatives": []
  }
];
export function createPlanner(model,goals){
 const fail=()=>{throw Error("V22_INVALID_MODEL")};
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.actions)||model.actions.length!==0||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||!Array.isArray(goals)||!goals.length)fail();
 const inputs=new Set(model.inputs),edges=new Map(),seen=new Set(inputs),goalMap=new Map();
 if(inputs.size!==model.inputs.length||model.inputs.some(x=>typeof x!=="string"))fail();
 for(const e of model.edges){
   if(!e||typeof e.id!=="string"||typeof e.then!=="string"||seen.has(e.then)||!e.when||!Object.keys(e.when).length||!Object.entries(e.when).every(([k,v])=>seen.has(k)&&typeof v==="boolean"&&(inputs.has(k)||v===true))||!e.evidence||e.evidence.url!=="https://garciloga.com/guias/"+e.evidence.slug||!/^[a-f0-9]{40}$/.test(e.evidence.blobSha??"")||typeof e.evidence.quote!=="string")fail();
   edges.set(e.then,{id:e.id,then:e.then,when:{...e.when},evidence:{...e.evidence}});seen.add(e.then);
 }
 function requirements(effect){
   const leaves=new Map(),trace=[];
   function visit(k,v){if(inputs.has(k)){if(leaves.has(k)&&leaves.get(k)!==v)fail();leaves.set(k,v);return;}const e=edges.get(k);if(!e||v!==true)fail();for(const [j,w] of Object.entries(e.when))visit(j,w);if(!trace.some(x=>x.then===e.then))trace.push(e);}
   visit(effect,true);return {leaves,trace};
 }
 for(const g of goals){
  if(!g||typeof g.id!=="string"||goalMap.has(g.id)||!edges.has(g.effect)||!["avoid_blocker","seek_documented_effect"].includes(g.mode)||!Array.isArray(g.alternatives))fail();
  const {leaves,trace}=requirements(g.effect),keys=new Set();
  for(const alt of g.alternatives){if(!alt||g.mode!=="avoid_blocker"||!leaves.has(alt.key)||typeof alt.value!=="boolean"||alt.value===leaves.get(alt.key)||keys.has(alt.key)||typeof alt.check!=="string")fail();keys.add(alt.key);}
  goalMap.set(g.id,{...g,alternatives:g.alternatives.map(x=>({...x})),leaves,trace});
 }
 function evaluate(leaves,assumptions){
  const missing=[],contradicted=[];
  for(const [key,expected] of leaves){if(!Object.hasOwn(assumptions,key))missing.push({key,expected});else if(assumptions[key]!==expected)contradicted.push({key,expected,observed:assumptions[key]});}
  return {state:contradicted.length?"condition_not_met":missing.length?"unknown":"condition_met",missing,contradicted};
 }
 return function plan(goalId,assumptions){
  const g=goalMap.get(goalId);
  if(!g||!assumptions||Object.getPrototypeOf(assumptions)!==Object.prototype||Object.entries(assumptions).some(([k,v])=>!inputs.has(k)||typeof v!=="boolean"))throw Error("V22_INVALID_REQUEST");
  const current=evaluate(g.leaves,assumptions),status=current.state==="unknown"?"more_information_required":g.mode==="avoid_blocker"?(current.state==="condition_met"?"modeled_blocker_present":"modeled_blocker_not_established"):(current.state==="condition_met"?"documented_effect_conditional":"documented_effect_not_established");
  const alternatives=current.state==="condition_met"&&g.mode==="avoid_blocker"?g.alternatives.map(a=>{const hypothetical={...assumptions,[a.key]:a.value};return {check:a.check,changedAssumption:{key:a.key,from:assumptions[a.key],to:a.value},modeledResult:evaluate(g.leaves,hypothetical).state,classification:"hypothetical_only",goalCompletionGuaranteed:false};}):[];
  return {goalId,mode:g.mode,status,assumptions:{...assumptions},requiredChecks:current.state==="unknown"?current.missing.map(({key})=>({key,kind:"verify_condition"})):[],trace:g.trace.map(e=>({rule:e.id,effect:e.then,conditions:{...e.when},evidence:{...e.evidence}})),alternatives,otherPrerequisitesMayExist:true,goalCompletionGuaranteed:false,permissionDecision:null,requiresLiveSourceCheck:true,requiresIndependentReview:true,productionApproved:false,actions:[]};
 };
}
