import type {Actor,attemptService} from './attempt-service.ts';
import type {comparisonPresentationService} from './comparison-presentation-service.ts';
import type {canonicalCompetencyView} from './competency-view.ts';
import {presentJourney,presentComparison,presentDebrief} from './presentation-server.ts';
import type {Locale} from '../localization/shared';
import type {ExperienceCandidates,RenderLease} from '../../app/components/detroid/experience/integration-gates.ts';

export type ExperienceReaderDependencies={
 actor:Actor;
 service:ReturnType<typeof attemptService>;
 comparison:ReturnType<typeof comparisonPresentationService>;
 readCompetencies:()=>Promise<ReturnType<typeof canonicalCompetencyView>|null>;
 /** Fresh verified server session after asynchronous protected reads. */
 revalidate:()=>Promise<boolean>;
};
/** Personal sandbox composition. IDs select records; they never grant permission.
 * Reuses the protected services. No scoring, evidence grants or corporate reads. */
export async function readPrismaExperience(deps:ExperienceReaderDependencies,input:{attemptId:string;compareId?:string;locale:Locale}):Promise<{lease:RenderLease;views:ExperienceCandidates}>{
 const {actor,service}=deps,actorId=actor.id;
 if(actor.active!==true)throw Error('FORBIDDEN');
 const path=await service.journey(actor,input.attemptId);
 const views:ExperienceCandidates={experience:{kind:'ready',journey:presentJourney(path,input.locale)},comparison:{kind:'empty'},competencies:{kind:'unavailable'},enterprise:{kind:'denied'}};
 let pair:Extract<RenderLease,{kind:'ready'}>['scope']={kind:'individual',attempt:{id:path.id,revision:path.revision},comparisonPair:null};
 const [competencies,submission,comparison,analysis]=await Promise.allSettled([
  deps.readCompetencies(),
  path.finished?service.submission(actor,path.id):Promise.resolve(null),
  input.compareId?(async()=>{
   if(input.compareId===path.id)throw Error('INVALID_COMPARISON');
   const right=await service.journey(actor,input.compareId!);
   return deps.comparison.compare(actor,{leftId:path.id,rightId:right.id,expectedLeftRevision:path.revision,expectedRightRevision:right.revision});
  })():Promise.resolve(null),
  path.finished?service.debrief(actor,path.id):Promise.resolve(null),
 ]);
 const forbidden=(result:PromiseSettledResult<unknown>)=>result.status==='rejected'&&result.reason instanceof Error&&['FORBIDDEN','NOT_FOUND'].includes(result.reason.message);
 // A denied sibling never leaves previously loaded personal data on screen.
 if([competencies,submission,comparison,analysis].some(forbidden))throw Error('NOT_FOUND');
 if(competencies.status==='fulfilled'&&competencies.value)views.competencies={kind:'ready',source:'authorized_canonical_competency_view',snapshot:competencies.value};
 else if(competencies.status==='rejected')views.competencies={kind:'error'};
 if(submission.status==='fulfilled'&&submission.value&&views.experience.kind==='ready'){
  const status=submission.value;
  if(status.revision!==path.revision)throw Error('REVISION_CONFLICT');
  views.experience.delivery={source:'authorized_submission',kind:!status.receipt?'not_submitted':status.receipt.reviewState==='reviewed'?'reviewed':'pending_review'};
 }
 if(input.compareId){
  if(comparison.status==='fulfilled'&&comparison.value){
   const value=presentComparison(comparison.value,input.locale);
   pair={...pair,comparisonPair:{left:value.left,right:value.right}};
   views.comparison={kind:'ready',source:'authorized_personal_comparison',comparison:value};
  }else views.comparison={kind:'unavailable'};
 }
 if(analysis.status==='fulfilled'&&analysis.value&&views.experience.kind==='ready'){
  if(analysis.value.revision!==path.revision)throw Error('REVISION_CONFLICT');
  const practice=presentDebrief(analysis.value,input.locale).practiceActions[0];
  if(practice)views.experience.nextPractice={source:'authorized_debrief',title:practice.title,objective:practice.objective,criterion:practice.closure};
 }
 const current=await service.journey(actor,path.id);
 if(current.revision!==path.revision)throw Error('REVISION_CONFLICT');
 if(!await deps.revalidate()||actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
 return {lease:{kind:'ready',scope:pair},views};
}
