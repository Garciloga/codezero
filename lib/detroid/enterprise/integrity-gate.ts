import {replay, validateScenario} from '../engine.ts';
import {editorialHash, type EditorialVersion} from './versioning.ts';
import {inspectCorporateLineage} from './lineage-preflight.ts';
import {hasTeamActorCoverage} from './role-coverage.ts';
import {inspectCorporateAuditTimeline} from './audit-timeline.ts';
import type {TeamAggregate} from './team-simulation.ts';
import type {EvaluationJournal} from './evaluation.ts';

/** Fail-closed integrity preflight; not identity authorization, SQL isolation or RLS. */
export type CorporateIntegrityFailure = 'INVALID_LINKS'|'INVALID_HASH'|'INVALID_GRAPH'|
  'INVALID_DECISION_ROLE'|'INVALID_TEAM_COVERAGE'|'INVALID_TEAM_AUDIT'|'INVALID_CLOSURE'|'INVALID_EVALUATION_AUDIT';
export type CorporateIntegrityResult = {
  status:'compatible'|'blocked'; failures:CorporateIntegrityFailure[];
};
export type CorporateIntegrationSnapshot = {
  editorial: EditorialVersion;
  assignment: TeamAggregate;
  evaluation?: EvaluationJournal | null;
};
const finish=(errors:CorporateIntegrityFailure[]):CorporateIntegrityResult=>{
  const failures=[...new Set(errors)].sort();
  return {status:failures.length?'blocked':'compatible',failures};
};
const goodId=(v:unknown):v is string=>typeof v==='string' && /^[A-Za-z0-9_-]{1,100}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);

/** Recalculates the published hash and replays every command using the actual Detroid engine.
 * Run only on a trusted, transactionally consistent snapshot loaded through authenticated RLS adapters.
 * A positive result is a consistency check, NOT a safety certificate or permission grant.
 */
export function verifyCorporateIntegrity(snapshot:unknown):CorporateIntegrityResult {
  const base=inspectCorporateLineage(snapshot);
  if(base.status!=='compatible')return finish(['INVALID_LINKS']);
  if(!record(snapshot))return finish(['INVALID_LINKS']);
  const {editorial,assignment,evaluation}=snapshot as unknown as CorporateIntegrationSnapshot;
  const errors:CorporateIntegrityFailure[]=[];
  const chronology=inspectCorporateAuditTimeline(editorial.publishedAt,assignment.audit,evaluation?.audit,evaluation?.submissions);
  if(!chronology.teamValid)errors.push('INVALID_TEAM_AUDIT');
  if(evaluation!==undefined&&evaluation!==null&&!chronology.evaluationValid)
    errors.push('INVALID_EVALUATION_AUDIT');
  try {
    if(editorial.contentHash!==editorialHash(editorial.content))errors.push('INVALID_HASH');
  }catch {errors.push('INVALID_HASH');}
  try {
    validateScenario(editorial.content.scenario);
    if(!hasTeamActorCoverage(editorial.content.scenario,editorial.content.bindings.nodeActors,
      assignment.seats.map(seat=>seat.fictionalActorId)))errors.push('INVALID_TEAM_COVERAGE');
    const commands=assignment.decisions.map(d=>d.command);
    const state=replay(editorial.content.scenario,commands);
    for(const [i,event] of state.events.entries()){
      const user=assignment.decisions[i].userId;
      const actor=assignment.seats.find(seat=>seat.userId===user)?.fictionalActorId;
      const validActors=editorial.content.bindings.nodeActors[event.node];
      if(!actor||!Array.isArray(validActors)||!validActors.includes(actor))errors.push('INVALID_DECISION_ROLE');
    }
    if(assignment.status==='closed'?!state.finished:assignment.status==='pending'&&state.events.length!==0)
      errors.push('INVALID_CLOSURE');
  }catch {errors.push('INVALID_GRAPH');}
  const audit=assignment.audit;
  if(!Array.isArray(audit)||!Number.isSafeInteger(assignment.revision)||assignment.revision!==audit.length||
     audit.length<1||audit[0]?.action!=='create'||
     audit.some((item,i)=>!item||item.sequence!==i+1||!goodId(item.requestId)||!goodId(item.actorId))){
    errors.push('INVALID_TEAM_AUDIT');
  }else{
    const decisions=audit.filter(event=>event.action==='decide');
    const activation=audit.findIndex(event=>event.action==='activate');
    const closing=audit.findIndex(event=>event.action==='close');
    const ids=audit.map(event=>event.requestId);
    const activated=audit.filter(event=>event.action==='activate').length;
    const closed=audit.filter(event=>event.action==='close').length;
    if(audit.some(event=>event.scenarioVersion!==assignment.scenarioVersion)||
      new Set(ids).size!==ids.length||activated!==(assignment.status==='pending'?0:1)||
      closed!==(assignment.status==='closed'?1:0)||
      audit.some(event=>!['create','activate','decide','close'].includes(event.action))||
      audit.filter(event=>event.action==='create').length!==1||decisions.length!==assignment.decisions.length||
      (assignment.status==='pending'?activation!==-1:activation<1)||
      (closing>=0)!==(assignment.status==='closed')||
      (closing>=0&&closing!==audit.length-1)||
      (assignment.status==='pending'&&activation>=0)||
      (assignment.status!=='pending'&&activation<0)||
      audit.some((event,i)=>event.action==='decide'&&(i<=activation||closing>=0&&i>=closing))||
      decisions.some((item,i)=>item.requestId!==assignment.decisions[i].command.requestId||
        item.actorId!==assignment.decisions[i].userId))errors.push('INVALID_TEAM_AUDIT');
  }
  if(evaluation!==undefined&&evaluation!==null){
    const audit=evaluation.audit;
    if(!Array.isArray(audit)||!Number.isSafeInteger(evaluation.revision)||audit.length!==evaluation.revision||
       audit.some((event,i)=>!event||event.sequence!==i+1||!goodId(event.requestId)||!goodId(event.actorId)||
         !['submit','review'].includes(event.action)||!goodId(event.participantId))||
       new Set(audit.map(event=>event.requestId)).size!==audit.length||
       !Array.isArray(evaluation.submissions)||
       evaluation.submissions.some(s=>!Number.isSafeInteger(s.revision)||s.revision<1||
         (s.status==='reviewed'&&s.review?.outcome!=='reviewed')||
         (s.status==='needs_changes'&&s.review?.outcome!=='needs_changes')||
         (s.status==='submitted'&&s.review!==null))){
      errors.push('INVALID_EVALUATION_AUDIT');
    }else{
      // Interleaved participants are allowed, but each participant must submit,
      // receive human review, then submit again only after changes were requested.
      const grouped=new Map<string,typeof audit>();
      for(const event of audit){
        const events=grouped.get(event.participantId)??[];
        events.push(event);grouped.set(event.participantId,events);
      }
      const submitted=new Set(evaluation.submissions.map(s=>s.participantId));
      if([...grouped.keys()].some(id=>!submitted.has(id)))errors.push('INVALID_EVALUATION_AUDIT');
      for(const submission of evaluation.submissions){
        const events=grouped.get(submission.participantId)??[];
        if(events.length!==submission.revision||events.length===0){errors.push('INVALID_EVALUATION_AUDIT');continue;}
        if(events.some((event,i)=>i%2===0
          ?event.action!=='submit'||event.actorId!==submission.participantId||event.reviewOutcome!==null
          :event.action!=='review'||event.actorId===submission.participantId||
            (event.reviewOutcome!=='reviewed'&&event.reviewOutcome!=='needs_changes')||
            (i<events.length-1&&event.reviewOutcome!=='needs_changes'))){
          errors.push('INVALID_EVALUATION_AUDIT');continue;
        }
        const last=events[events.length-1];
        if(submission.status==='submitted'){
          if(last.action!=='submit')errors.push('INVALID_EVALUATION_AUDIT');
        }else if(last.action!=='review'||!submission.review||
          last.actorId!==submission.review.reviewerId||last.reviewOutcome!==submission.review.outcome){
          errors.push('INVALID_EVALUATION_AUDIT');
        }
      }
    }
  }
  return finish(errors);
}
