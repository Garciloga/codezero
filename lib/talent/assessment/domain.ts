import templates from "./official-templates.json" with {type:"json"};

export type Criterion = {
  id:string; title:string; competencies:string[]; complexity:string; level:number; weight:number;
  objective:string; observable:string; question:string; anchors:string[];
  source:{path:string; key:string; activity:string; level:number};
  knowledgeCheck?:{prompt:string;options:string[];correctIndex:number;feedback:string;sourcePath:string};
};
export type Rubric = {program:string; title:string; version:string; sourceDigest:string;
  editorialReview:string; weighting:string; criteria:Criterion[]};
export type Observation = {criterionId:string; response:string; notes:string; justification:string;
  score:number|null; evidenceIds:string[];answerIndex?:number|null};
export type Review = {status:"preliminary"|"human_validated"; observations:Observation[]; recommendation:string};
export const OFFICIAL_TEMPLATES:readonly Rubric[] = templates;
export function invalid():never {throw new Error("TALENT_INVALID_INPUT");}
export function text(value:unknown, max=12000):string {
  if(typeof value!=="string" || value.length>max || value.includes("\u0000")) invalid();
  return value;
}
export function uuid(value:unknown):string {
  const s=text(value,36);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) invalid();
  return s.toLowerCase();
}
export function officialTemplate(program:string):Rubric {
  return structuredClone(OFFICIAL_TEMPLATES.find(t=>t.program===program) ?? invalid());
}
export function validateRubric(value:unknown):Rubric {
  const r=value as Rubric;
  if(!r || !OFFICIAL_TEMPLATES.some(t=>t.program===r.program) ||
    !Array.isArray(r.criteria) || !r.criteria.length || r.criteria.length>100) invalid();
  text(r.title,160); text(r.version,100); text(r.sourceDigest,64);
  const official=officialTemplate(r.program), seen=new Set<string>();
  if(r.sourceDigest!==official.sourceDigest || r.editorialReview!=="pending" || !r.version.trim()) invalid();
  for(const c of r.criteria) {
    const source=official.criteria.find(x=>x.id===c.id);
    if(!source || c.level!==source.level || seen.has(c.id) || !Number.isFinite(c.weight) || c.weight<=0 || c.weight>100 ||
      JSON.stringify(c.competencies)!==JSON.stringify(source.competencies) ||
      JSON.stringify(c.source)!==JSON.stringify(source.source) ||
      !["fundamental","applied","strategic"].includes(c.complexity) ||
      !Array.isArray(c.anchors) || c.anchors.length!==4) invalid();
    seen.add(c.id);
    for(const v of [c.title,c.objective,c.observable,c.question,...c.anchors]) if(!text(v).trim()) invalid();
    if(c.knowledgeCheck) {
      const k=c.knowledgeCheck;
      if(!Array.isArray(k.options)||k.options.length<2||k.options.length>10||!Number.isInteger(k.correctIndex)||
        k.correctIndex<0||k.correctIndex>=k.options.length) invalid();
      for(const v of [k.prompt,k.feedback,k.sourcePath,...k.options]) if(!text(v).trim()) invalid();
    }
  }
  return structuredClone(r);
}
export function validateReview(rubric:Rubric,value:unknown):Review {
  const r=value as Review;
  if(!r || !["preliminary","human_validated"].includes(r.status) || !Array.isArray(r.observations) ||
    r.observations.length>rubric.criteria.length) invalid();
  text(r.recommendation,4000);
  const seen=new Set<string>();
  for(const o of r.observations) {
    if(!rubric.criteria.some(c=>c.id===o.criterionId) || seen.has(o.criterionId) ||
      (o.score!==null && (!Number.isInteger(o.score) || o.score<1 || o.score>4)) ||
      !Array.isArray(o.evidenceIds) || o.evidenceIds.length>20) invalid();
    seen.add(o.criterionId);
    for(const s of [o.response,o.notes,o.justification]) text(s);
    o.evidenceIds.forEach(uuid);
    if(new Set(o.evidenceIds).size!==o.evidenceIds.length) invalid();
    if(o.answerIndex!==undefined&&o.answerIndex!==null) {
      const k=rubric.criteria.find(c=>c.id===o.criterionId)?.knowledgeCheck;
      if(!k||!Number.isInteger(o.answerIndex)||o.answerIndex<0||o.answerIndex>=k.options.length) invalid();
    }
    if(o.score!==null && (!o.justification.trim() || (!o.response.trim() && !o.evidenceIds.length))) invalid();
    // Machine drafts cannot masquerade as validated observations.
    if(r.status==="human_validated" && !o.justification.trim()) invalid();
  }
  if(r.status==="human_validated" && (seen.size!==rubric.criteria.length || !r.recommendation.trim())) invalid();
  return structuredClone(r);
}
/** Suggestions are never decisions. No pipeline mutations and no automatic rejection. */
export function preliminary(rubric:Rubric, observations:Observation[]):Review {
  return validateReview(rubric,{status:"preliminary",observations,
    recommendation:"Pendiente de validación humana; solicitar evidencia donde falte observación."});
}
export function report(rubric:Rubric, review:Review) {
  validateReview(rubric,review);
  const results=rubric.criteria.map(c=>{
    const o=review.observations.find(x=>x.criterionId===c.id);
    return {criterionId:c.id,title:c.title,competencies:c.competencies,weight:c.weight,score:o?.score??null,
      observation:o?.justification??"",response:o?.response??"",evidenceIds:o?.evidenceIds??[]};
  });
  const total=results.reduce((n,r)=>n+r.weight,0), observed=results.filter(r=>r.score!==null);
  const weight=observed.reduce((n,r)=>n+r.weight,0);
  const names=[...new Set(results.flatMap(r=>r.competencies))];
  const checks=rubric.criteria.flatMap(c=>{
    const o=review.observations.find(x=>x.criterionId===c.id);
    return c.knowledgeCheck&&o?.answerIndex!==undefined&&o.answerIndex!==null?
      [{criterionId:c.id,weight:c.weight,correct:o.answerIndex===c.knowledgeCheck.correctIndex}]:[];
  });
  const automaticWeight=checks.reduce((n,c)=>n+c.weight,0);
  return {program:rubric.program,rubricVersion:rubric.version,sourceDigest:rubric.sourceDigest,
    automaticPreliminary:{kind:"official_knowledge_check",status:"preliminary",coverage:automaticWeight/total,
      score:automaticWeight?100*checks.reduce((n,c)=>n+(c.correct?c.weight:0),0)/automaticWeight:null,
      notice:"Resultado objetivo de conocimientos; no valida habilidades observables ni decide la contratación."},
    status:review.status,coverage:weight/total,score:weight?observed.reduce((n,r)=>n+r.weight*r.score!,0)/weight:null,
    competencies:names.map(competency=>{
      const all=results.filter(r=>r.competencies.includes(competency));
      const measured=all.filter(r=>r.score!==null), w=measured.reduce((n,r)=>n+r.weight,0);
      return {competency,score:w?measured.reduce((n,r)=>n+r.weight*r.score!,0)/w:null,
        coverage:w/all.reduce((n,r)=>n+r.weight,0)};
    }),
    strengths:observed.filter(r=>r.score!>=3).map(r=>r.criterionId),
    gaps:observed.filter(r=>r.score!<3).map(r=>r.criterionId),
    unobserved:results.filter(r=>r.score===null).map(r=>r.criterionId),
    recommendation:review.recommendation,reviewable:true,results};
}
export function compare(items:{applicationId:string; vacancyId:string; rubricId:string; rubric:Rubric; review:Review}[]) {
  if(items.length<2 || items.length>10 || new Set(items.map(i=>i.applicationId)).size!==items.length ||
    items.some(i=>i.vacancyId!==items[0].vacancyId || i.rubricId!==items[0].rubricId)) invalid();
  // Preserve requested order: no automated ranking or selection.
  return items.map(i=>({applicationId:i.applicationId,...report(i.rubric,i.review)}));
}
