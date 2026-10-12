import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const data=JSON.parse(read("docs/operations/drafts/garciloga-next-deploy-inert-whitelist-20261012.DRAFT.json"));
const scope=JSON.parse(read("docs/operations/drafts/garciloga-cierre-scope-20261012.DRAFT.json"));
const acad=JSON.parse(read("docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json"));
const probes=JSON.parse(read("docs/academy/garciloga4-A01-A09-calibration-probes.DRAFT.json"));
test("next release accepts only sixteen inert source/document candidates and never the whole PR",()=>{
  assert.equal(data.version,1);
  assert.equal(data.stage,"BORRADOR_LISTO_PARA_PAQUETE_INERTE");
  assert.equal(data.readyInertCandidates.length,16);
  assert.equal(new Set(data.readyInertCandidates.map(x=>x.id)).size,16);
  assert.equal(data.gates.wholePR64SafeToMerge,false);
  assert.equal(data.gates.approvedMerge,false);
  assert.equal(data.gates.approvedProductionDeploy,false);
  assert.equal(data.gates.flaggableCodeMustRemainOff,true);
  assert.equal(scope.draftReadyInertSubset.candidateCount,16);
  assert.equal(scope.draftReadyInertSubset.productionDeployApproved,false);
  assert.equal(scope.records.length,72);
  assert.ok(scope.records.every(x=>!x.productionReady&&!x.publicReady));
  for(const c of data.readyInertCandidates){
    assert.equal(c.status,"BORRADOR_LISTO_PARA_PAQUETE_INERTE");
    assert.equal(c.readyForPublicUse,false);
    assert.equal(c.productionReadiness,false);
    assert.equal(c.enabledInProduction,false);
    assert.equal(c.requiresNoPublicFeatureActivation,true);
    assert.ok(c.files.length>0&&c.tests.length>0);
    for(const p of [...c.files,...c.tests])assert.ok(existsSync(new URL("../"+p,import.meta.url)),"missing "+p);
  }
});
test("nine rubrics are owner-approved documents while nine answer calibrations remain blocked",()=>{
 assert.equal(acad.humanRubricsApproved,9);
 assert.equal(probes.humanRubricsApproved,9);
 assert.equal(probes.probes.length,9);
 assert.equal(probes.probes.filter(x=>x.verdict==="PENDING").length,9);
 assert.ok(probes.probes.every(x=>x.automaticApproval===false));
 assert.ok(acad.academicItems.every(x=>x.individualRubricApprovedByHuman&&x.humanVerdict==="approved"
 &&x.reviewedVersion==="proposal_2026_10_12_v1"&&!x.publishable&&!x.certificateIssuable&&x.comingSoon));
 assert.equal(data.gates.allNineRubricsApproved,true);
 assert.equal(data.gates.allNineCalibrationProbesPending,true);
});
test("disabled preview, role home and feedback stay protected until new authorization",()=>{
 const inicio=read("app/inicio/page.tsx");
 const faro=read("app/internal/faro-lab-preview/page.tsx");
 const route=read("app/api/decisions/step/route.ts");
 assert.match(inicio,/GARCILOGA_ROLE_HOME !== '1'/);
 assert.match(faro,/GARCILOGA_FARO_INTERNAL_PREVIEW!=="1"\)notFound\(\)/);
 assert.match(route,/GARCILOGA_ASSESSMENT_DEBRIEF===\x221\x22/);
 assert.match(route,/GARCILOGA_ASSESSMENT_FEEDBACK===\x221\x22/);
});
