/** V21 offline curated conditional model. No statistical causality, live facts, actions or permission decisions. */
export const RELATIONS=[
  {
    "id": "capacity-import",
    "when": {
      "licenseAvailable": false
    },
    "then": "bulk_import_blocked",
    "rule": "bulk-import-capacity",
    "e": 1,
    "quote": "Si el cupo está lleno, no se puede invitar, importar, reservar"
  },
  {
    "id": "capacity-rehire",
    "when": {
      "licenseAvailable": false
    },
    "then": "rehire_prerequisite_missing",
    "rule": "rehire-capacity",
    "e": 0,
    "quote": "debe haber una licencia disponible"
  },
  {
    "id": "bulk-open-shift",
    "when": {
      "bulkOffboarding": true,
      "openShift": true
    },
    "then": "bulk_offboarding_rejected_without_partial_changes",
    "rule": "bulk-offboarding-open-shift",
    "e": 0,
    "quote": "alguien tiene una jornada de asistencia abierta, el lote se rechaza sin bajas parciales"
  },
  {
    "id": "presence-review",
    "when": {
      "entryWithoutValidatedPresence": true
    },
    "then": "attendance_review_required",
    "rule": "offline-presence",
    "e": 1,
    "quote": "La marca queda para revisión"
  },
  {
    "id": "presence-provisional",
    "when": {
      "entryWithoutValidatedPresence": true,
      "connectionFailed": true
    },
    "then": "provisional_entry",
    "rule": "offline-presence",
    "e": 1,
    "quote": "si la conexión falló, se conserva como provisional"
  },
  {
    "id": "provisional-hr-review",
    "when": {
      "provisional_entry": true
    },
    "then": "hr_review_pending",
    "rule": "offline-presence",
    "e": 0,
    "quote": "las entradas provisionales quedan pendientes de revisión de Recursos Humanos"
  },
  {
    "id": "pocket-employee",
    "when": {
      "pocketAssigned": true,
      "employeeRole": true
    },
    "then": "employee_self_switch_to_classic_blocked",
    "rule": "pocket-classic",
    "e": 1,
    "quote": "Mientras Pocket esté asignado, los empleados no pueden cambiar a Clásico"
  },
  {
    "id": "overtime-clock",
    "when": {
      "overtimeApproved": true
    },
    "then": "actual_clock_in_out_still_required",
    "rule": "overtime-clock",
    "e": 0,
    "quote": "debes seguir registrando tu entrada y salida reales"
  },
  {
    "id": "signature-receipt",
    "when": {
      "signatureDocumentCompleted": true
    },
    "then": "receipt_control_documented",
    "rule": "signature-receipt",
    "e": 1,
    "quote": "junto a cada documento ya completado pulsa «Comprobante»"
  },
  {
    "id": "absence-started",
    "when": {
      "cancelAbsence": true,
      "absenceStarted": true
    },
    "then": "request_hr_attendance_reconciliation",
    "rule": "absence-reconciliation",
    "e": 0,
    "quote": "Si la ausencia ya comenzó, pide a Recursos Humanos una conciliación de asistencia"
  },
  {
    "id": "approval-config",
    "when": {
      "overtimeApprovalConfigChanged": true
    },
    "then": "approval_config_applies_to_new_requests_only",
    "rule": "overtime-approval",
    "e": 0,
    "quote": "Solo aplica a solicitudes nuevas"
  },
  {
    "id": "multicenter",
    "when": {
      "requireCenterPresence": true,
      "centerPresenceShieldActive": false
    },
    "then": "center_presence_prerequisite_missing",
    "rule": "multicenter-prerequisite",
    "e": 0,
    "quote": "ese centro debe tener Presence Shield activo con su punto GPS"
  }
];
export function buildCausalModel(specs,v9,a,manifest,sha){
 const bad=()=>{throw Error("V21_INVALID_EVIDENCE")};
 if(v9?.id!=="garciloga-cross-module-v9"||v9.sourceStatus!=="repository_faq_anchors_checked_not_live_verified"||a?.id!=="garciloga-evidence-composer-v11"||manifest?.schema!==1||manifest.source!=="read_only_supabase_public_nara_site_pages"||manifest.candidateBlobSha!==sha||!/^[a-f0-9]{40}$/.test(sha)||!Array.isArray(v9.rules)||!Array.isArray(a.guides)||!Array.isArray(manifest.rows)||!Array.isArray(specs)||!specs.length||specs.length>30)bad();
 const rules=new Map(v9.rules.map(r=>[r.id,r])),guides=new Map(a.guides.map(g=>[g.slug,g])),rows=new Map(manifest.rows.map(r=>[r.slug,r]));
 if(rules.size!==v9.rules.length||guides.size!==a.guides.length||rows.size!==manifest.rows.length||rows.size!==guides.size)bad();
 const outputs=new Set(),ids=new Set(),edges=[];
 for(const s of specs){
  if(!s||typeof s.id!=="string"||ids.has(s.id)||typeof s.then!=="string"||outputs.has(s.then)||!s.when||Array.isArray(s.when)||!Object.keys(s.when).length||Object.keys(s.when).length>3||Object.entries(s.when).some(([k,v])=>!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(k)||typeof v!=="boolean")||!/^[a-z][a-z0-9_]{0,80}$/.test(s.then)||typeof s.quote!=="string"||s.quote.length<12)bad();
  ids.add(s.id);outputs.add(s.then);
  const ev=rules.get(s.rule)?.evidence?.[s.e],g=guides.get(ev?.slug),row=rows.get(ev?.slug);
  if(!g||!row||!Array.isArray(g.faqs)||!Array.isArray(row.matched_indices)||Number(row.total)!==g.faqs.length||Number(row.exact_pairs)!==row.matched_indices.length||new Set(row.matched_indices).size!==row.matched_indices.length||!row.matched_indices.every(i=>Number.isInteger(i)&&i>=0&&i<g.faqs.length)||g.url!=="https://garciloga.com/guias/"+g.slug||ev.url!==g.url||g.source?.blobSha!==ev.source?.blobSha||g.source?.path!==ev.source?.path||!/^[a-f0-9]{40}$/.test(g.source?.blobSha??""))bad();
  const matches=g.faqs.map((f,i)=>({f,i})).filter(({f})=>f.question===ev.question&&typeof f.answer==="string"&&f.answer.includes(ev.anchor)&&f.answer.includes(s.quote));
  if(matches.length!==1||!row.matched_indices.includes(matches[0].i))bad();
  edges.push({id:s.id,when:{...s.when},then:s.then,evidence:{slug:g.slug,url:g.url,path:g.source.path,blobSha:g.source.blobSha,faqIndex:matches[0].i,question:ev.question,quote:s.quote}});
 }
 const inputs=[...new Set(edges.flatMap(e=>Object.keys(e.when)).filter(k=>!outputs.has(k)))].sort();
 const done=new Set(inputs),pending=[...edges],ordered=[];
 while(pending.length){const i=pending.findIndex(e=>Object.keys(e.when).every(k=>done.has(k)));if(i<0)bad();const [e]=pending.splice(i,1);if(Object.entries(e.when).some(([k,v])=>outputs.has(k)&&v!==true))bad();ordered.push(e);done.add(e.then);}
 return {id:"nara-causal-preview-v21",schema:1,inputs,edges:ordered,candidateSha:sha,scope:"offline_editorial_hypotheses",productionApproved:false,actions:[]};
}
export function simulateCausal(model,assumptions){
 const invalid=()=>{throw Error("V21_INVALID_SCENARIO")};
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||!assumptions||Object.getPrototypeOf(assumptions)!==Object.prototype||Object.entries(assumptions).some(([k,v])=>!model.inputs.includes(k)||typeof v!=="boolean"))invalid();
 const states=new Map(Object.entries(assumptions)),conclusions=[],unknown=[];
 for(const e of model.edges){
  const conditions=Object.entries(e.when);
  if(conditions.some(([k,v])=>states.has(k)&&states.get(k)!==v))continue;
  const missing=conditions.filter(([k])=>!states.has(k)).map(([k])=>k);
  if(missing.length){unknown.push({rule:e.id,missing});continue;}
  states.set(e.then,true);
  conclusions.push({effect:e.then,rule:e.id,conditions:{...e.when},evidence:e.evidence,classification:"conditional_editorial_inference_not_live_fact"});
 }
 return {status:conclusions.length?"conditional_preview":"insufficient_assumptions",assumptions:{...assumptions},conclusions,unknown,requiresLiveSourceCheck:true,requiresIndependentReview:true,permissionDecision:null,productionApproved:false,actions:[],probability:null};
}
