import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluateIntensiveFaroDraft} from "../lib/garciloga4-intensive-draft-policy.ts";
const catalog=JSON.parse(readFileSync(new URL("../docs/academy/faro-seven-intensive-programs.DRAFT.json",import.meta.url),"utf8"));
const all=catalog.programs.flatMap(p=>p.stages);
const basic=all[0];
const answer=(stage=basic,extra={})=>({
 submissionId:"submission_demo_001",learnerId:"learner_demo_001",stageId:stage.id,
 rubricVersion:"rubric_draft_v01",selectedChoiceId:"choice2",
 explanation:"Distingo que el error 401 aparece únicamente con dos perfiles de acceso y no afecta a todas las cuentas. Hay evidencia parcial, todavía no puedo inferir un fallo global ni atribuir causa raíz. Compararé roles con usuarios ficticios de ambas organizaciones y registraré los resultados observados y esperados, sin solicitar credenciales. Si una prueba cruza los límites de empresa, retendré el cambio, escalaré a seguridad y avisaré al cliente solo lo confirmado. Identificaré al responsable, el criterio de cierre y la próxima comprobación.",
 factVsHypothesis:"Hecho comprobado: dos perfiles ficticios ven 401; hipótesis: existe un permiso incompleto por rol.",
 alternatives:"Alternativa A: elevar privilegios, descartada por riesgo. Alternativa B: verificar matriz de roles en sandbox.",
 ownerNextStep:"Soporte recopilará prueba sin secretos, la enviará a Ingeniería y fijará revisión a las 14:00 UTC.",
 evidence:stage.evidenceRequirements.map((key,i)=>({key,reference:"synthetic-evidence-"+i,verifiedByServer:true})),
 ...extra
});
const verdict=(entry,extra={})=>({
 submissionId:entry.submissionId,stageId:entry.stageId,learnerId:entry.learnerId,
 rubricVersion:entry.rubricVersion,reviewerId:"reviewer_demo_02",independent:true,approved:true,
 criticalFailure:false,scores:{evidence:4,reasoning:4,risk:4,communication:4,execution:4},...extra
});
test("R01=C seven intensive programs contain 35 distinct 5-stage reviewable challenges",()=>{
 assert.equal(catalog.programs.length,7);
 assert.equal(all.length,35);
 const ids=new Set();
 for(const program of catalog.programs){
  assert.equal(program.stages.length,5);
  assert.equal(program.status,"DRAFT_ONLY");
  assert.equal(program.translationsHumanReviewed,false);
  assert.equal(program.requiresIndependentHumanReview,true);
  assert.ok(program.inputMetrics.length>=3);
  assert.ok(program.skillGoal.length>65);
  for(const stage of program.stages){
    assert.ok(!ids.has(stage.id));ids.add(stage.id);
    assert.equal(stage.choices.length,3);
    assert.equal(new Set(stage.choices.map(c=>c.id)).size,3);
    assert.ok(stage.scenario.length>75);
    assert.ok(stage.learnerTask.length>85);
    assert.equal(stage.evidenceRequirements.length,3);
    assert.ok(stage.criticalMisstep.length>18);
    assert.ok(stage.reviewerChallenge.endsWith("?"));
    assert.equal(stage.approvedCorrectAnswer,null);
    assert.equal(stage.autogradingPermitted,false);
    assert.equal(stage.transitionRequiresHumanSignoff,true);
    assert.ok(stage.learnerSubmission.minCharacters>=320);
  }
 }
 assert.equal(all.reduce((n,x)=>n+x.choices.length,0),105);
 assert.equal(catalog.generalPolicy.autoAdvance,false);
 assert.equal(catalog.generalPolicy.certificateIssued,false);
});
test("Q11: option selection and an explanation cannot pass without independently verified evidence",()=>{
 const incomplete=answer(basic,{evidence:[]});
 assert.equal(evaluateIntensiveFaroDraft(basic,incomplete,null).status,"missing_evidence");
 const withEvidence=answer();
 assert.equal(evaluateIntensiveFaroDraft(basic,withEvidence,null).status,"pending_human_review");
 assert.equal(evaluateIntensiveFaroDraft(basic,{...withEvidence,explanation:"terminé"},null).status,"missing_evidence");
 assert.equal(evaluateIntensiveFaroDraft(basic,withEvidence,verdict(withEvidence)).status,"privately_completed");
 const pass=evaluateIntensiveFaroDraft(basic,withEvidence,verdict(withEvidence));
 assert.equal(pass.certificateIssued,false);
 assert.equal(pass.autoNextStage,false);
});
test("Q11: human review cannot be student-authored, cross-submission or falsified",()=>{
 const entry=answer();
 for(const invalid of [
  {learnerId:"other_student"},{stageId:"other_case"},{submissionId:"other_submission"},
  {rubricVersion:"outdated_version"},{reviewerId:entry.learnerId},{independent:false}
 ])assert.throws(()=>evaluateIntensiveFaroDraft(basic,entry,verdict(entry,invalid)),/INVALID_INDEPENDENT_REVIEW/);
 assert.throws(()=>evaluateIntensiveFaroDraft(basic,entry,verdict(entry,{
 scores:{evidence:4,reasoning:4,risk:5,communication:4,execution:4}
 })),/INVALID_INTENSIVE_SCORES/);
});
test("Q11: critical failure and weak rubric must require revision despite selected option",()=>{
 const entry=answer();
 assert.equal(evaluateIntensiveFaroDraft(basic,entry,verdict(entry,{criticalFailure:true})).status,"needs_revision");
 assert.equal(evaluateIntensiveFaroDraft(basic,entry,verdict(entry,{approved:false})).status,"needs_revision");
 assert.equal(evaluateIntensiveFaroDraft(basic,entry,verdict(entry,{
 scores:{evidence:3,reasoning:2,risk:1,communication:2,execution:2}
 })).status,"needs_revision");
});
test("Q06: forged or duplicated evidence cannot complete stage",()=>{
 const entry=answer();
 const evidence=entry.evidence;
 for(const forged of [
  [{...evidence[0],verifiedByServer:false},...evidence.slice(1)],
  [evidence[0],{...evidence[1],reference:evidence[0].reference},evidence[2]],
  [evidence[0],evidence[0],evidence[2]],
  [{...evidence[0],key:"private_client_secret"},...evidence.slice(1)]
 ])assert.throws(()=>evaluateIntensiveFaroDraft(basic,{...entry,evidence:forged},null),/UNVERIFIED_OR_DUPLICATE_EVIDENCE/);
 assert.throws(()=>evaluateIntensiveFaroDraft(basic,{...entry,stageId:"other-company-run"},null),/INVALID_STAGE_OR_OWNERSHIP/);
});

test("R01: seven advanced capstones contain 21 defensible strategies and reviewer checkpoints",()=>{
 let total=0;
 for(const p of catalog.programs){
  const c=p.integratedCapstone;
  assert.equal(c.signoff,"independent_human_review_required");
  assert.equal(c.privateOnly,true);
  assert.equal(c.certificateIssued,false);
  assert.equal(c.autoBestAnswer,null);
  assert.equal(c.strategies.length,3);
  assert.equal(c.requiredCalculations.length,2);
  assert.equal(c.humanReviewerQuestions.length,2);
  assert.ok(c.scenario.length>100);
  assert.equal(new Set(c.strategies.map(s=>s.title)).size,3);
  for(const strategy of c.strategies){
    assert.ok(strategy.benefit.length>30);
    assert.ok(strategy.cost.length>25);
    assert.ok(strategy.risk.length>30);
  }
  total+=c.strategies.length;
 }
 assert.equal(total,21);
});
