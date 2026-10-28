/** Presentation-independent progress contracts for web, app and widgets.
 * Caller must supply only records authorized for the current context.
 */
export type Evidence = {id:string;competency:string;caseId:string;observedAt:string;level:number;review:'pending'|'reviewed';assistance:'guided'|'independent'};
export type Target = {competency:string;expected:number};
export function completion(completed: readonly string[], applicable: readonly string[]) {
 const scope=new Set(applicable),done=new Set(completed.filter(k=>scope.has(k)));
 return {done:done.size,total:scope.size,percent:scope.size?Math.round(done.size/scope.size*100):null};
}
export function competencySignals(evidence: readonly Evidence[], targets: readonly Target[], now: string) {
 const instant=Date.parse(now);if(!Number.isFinite(instant))throw Error('INVALID_DATE');
 if(new Set(targets.map(t=>t.competency)).size!==targets.length || targets.some(t=>!Number.isInteger(t.expected)||t.expected<0||t.expected>4))throw Error('INVALID_TARGET');
 const valid=evidence.filter(e=>e.id&&e.caseId&&Number.isInteger(e.level)&&e.level>=0&&e.level<=4&&Number.isFinite(Date.parse(e.observedAt))&&Date.parse(e.observedAt)<=instant);
 // One latest reviewed observation per independent case; repeats never add coverage.
 return targets.map(target=>{
  const all=valid.filter(e=>e.competency===target.competency);
  const cases=new Map<string,Evidence>();
  for(const e of all.filter(e=>e.review==='reviewed')){const old=cases.get(e.caseId);if(!old||Date.parse(e.observedAt)>Date.parse(old.observedAt)||(e.observedAt===old.observedAt&&e.id>old.id))cases.set(e.caseId,e);}
  const records=[...cases.values()];
  const sufficient=records.length>=3,independent=records.filter(e=>e.assistance==='independent');
  // Conservative indicative signal, never a replacement for the canonical validated level.
  const indicative=sufficient?Math.min(...records.map(e=>e.level)):null;
  const status=indicative===null?'insufficient_evidence':indicative<target.expected?'needs_practice':'supported';
  return {...target,status,indicative,independentCases:independent.length,cases:records.length,pending:all.filter(e=>e.review==='pending').length,evidenceIds:records.map(e=>e.id),nextAction:status==='insufficient_evidence'?'gather_evidence':status==='needs_practice'?'practice_and_review':'transfer_to_new_case'};
 });
}
export function campaignProgress(input:{completedChapters:string[];applicableChapters:string[];visitedAlternatives:string[];explorableAlternatives:string[];finishedActions:string[];assignedActions:string[]}) {
 return {
  campaign:completion(input.completedChapters,input.applicableChapters),
  exploration:completion(input.visitedAlternatives,input.explorableAlternatives),
  developmentPlan:completion(input.finishedActions,input.assignedActions),
  // Academic progress and canonical competency levels must come from their own sources.
 };
}
