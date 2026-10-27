import {companyName,type Metrics} from './engine.ts';
import {DETROID_STAGES} from './campaign.ts';
import {completion} from './progress.ts';
import {debriefF1,f1ActionIdentity,replayF1,validateF1Case,viewF1,type F1Action,type F1Case,type F1Envelope,type F1Replay} from './f1-professional-simulation.ts';

/** Trusted, versioned editorial contract, not a published campaign registry.
 * Carry lists are explicit: unlisted metrics/resources use the new case defaults.
 * Knowledge is case-local; consulting a fact in one chapter never researches another.
 */
export type F1CampaignChapter={
 id:string;stage:typeof DETROID_STAGES[number]['id'];case:F1Case;
 carryMetrics:string[];carryResources:string[];
};
export type F1CampaignEffect={id:string;fromChapter:string;node:string;choice:string;atChapter:string;delta:Metrics};
export type F1CampaignDefinition={id:string;version:number;chapters:F1CampaignChapter[];effects:F1CampaignEffect[]};
export type F1CampaignAction=
 |{kind:'chapter_action';chapter:string;action:F1Action}
 |{kind:'continue';requestId:string;chapter:string}
 |{kind:'rename';requestId:string;company:string};
export type F1CampaignEnvelope={campaignId:string;campaignVersion:number;company:string;actions:F1CampaignAction[]};
export type F1CampaignObservedEffect={
 key:string;causeChapter:string;causeSequence:number;observedChapter:string;delta:Metrics;before:Metrics;after:Metrics;
};
type PendingEffect={definition:F1CampaignEffect;causeSequence:number};
type ChapterReplay={
 id:string;stage:F1CampaignChapter['stage'];definition:F1Case;attempt:F1Envelope;result:F1Replay;
 companyAtOpen:string;companyAtCompletion:string|null;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
function check(value:unknown,message:string):asserts value{if(!value)throw Error(message);}
const unique=(values:string[])=>new Set(values).size===values.length;
const own=(object:object,key:string)=>Object.hasOwn(object,key);

/** Ordering prevents chapter loops and retroactive effects. Does not calibrate content. */
export function validateF1Campaign(definition:F1CampaignDefinition){
 check(definition&&id(definition.id)&&Number.isSafeInteger(definition.version)&&definition.version>0,'INVALID_F1_CAMPAIGN');
 const chapters=definition.chapters;
 check(Array.isArray(chapters)&&chapters.length>0&&chapters.length<=24,'INVALID_F1_CAMPAIGN_CHAPTERS');
 check(chapters.every(c=>c&&id(c.id))&&unique(chapters.map(c=>c.id)),'INVALID_F1_CAMPAIGN_CHAPTERS');
 let lastStage=-1;const counts=new Map<string,number>();
 for(const [index,chapter]of chapters.entries()){
  validateF1Case(chapter.case);
  const stage=DETROID_STAGES.findIndex(s=>s.id===chapter.stage);
  check(stage>=lastStage&&stage>=0,'INVALID_F1_CAMPAIGN_STAGE');lastStage=stage;
  counts.set(chapter.stage,(counts.get(chapter.stage)??0)+1);
  check(counts.get(chapter.stage)!<=3,'INVALID_F1_CAMPAIGN_STAGE');
  for(const [list,kind]of [[chapter.carryMetrics,'metrics'],[chapter.carryResources,'resources']] as const){
   check(Array.isArray(list)&&list.length<=64&&unique(list)&&list.every(id),'INVALID_F1_CAMPAIGN_CARRY');
   if(index===0){check(list.length===0,'INVALID_F1_CAMPAIGN_CARRY');continue;}
   const previous=chapters[index-1].case;
   const before=kind==='metrics'?previous.scenario.initial:previous.resources;
   const after=kind==='metrics'?chapter.case.scenario.initial:chapter.case.resources;
   check(list.every(key=>own(before,key)&&own(after,key)),'INVALID_F1_CAMPAIGN_CARRY');
  }
 }
 check(Array.isArray(definition.effects)&&definition.effects.length<=256&&definition.effects.every(e=>e&&id(e.id))&&unique(definition.effects.map(e=>e.id)),'INVALID_F1_CAMPAIGN_EFFECTS');
 for(const effect of definition.effects){
  const source=chapters.findIndex(c=>c.id===effect.fromChapter),target=chapters.findIndex(c=>c.id===effect.atChapter);
  check(source>=0&&target>source,'INVALID_F1_CAMPAIGN_EFFECT');
  const scene=chapters[source].case.scenario.nodes.find(n=>n.id===effect.node);
  check(scene?.choices.some(c=>c.id===effect.choice),'INVALID_F1_CAMPAIGN_EFFECT');
  check(effect.delta&&typeof effect.delta==='object'&&!Array.isArray(effect.delta),'INVALID_F1_CAMPAIGN_EFFECT');
  const entries=Object.entries(effect.delta);
  check(entries.length>0&&entries.length<=64&&entries.every(([key,value])=>id(key)&&own(chapters[target].case.scenario.initial,key)&&Number.isFinite(value)),'INVALID_F1_CAMPAIGN_EFFECT');
 }
}

/** Server-only replay. Derived chapter definitions include inherited initial state;
 * never persist them as a new standalone case version or send them to the learner.
 */
export function replayF1Campaign(definition:F1CampaignDefinition,input:F1CampaignEnvelope){
 validateF1Campaign(definition);
 check(input&&input.campaignId===definition.id&&input.campaignVersion===definition.version,'F1_CAMPAIGN_VERSION_MISMATCH');
 check(Array.isArray(input.actions)&&input.actions.length<=8192,'F1_CAMPAIGN_ACTION_LIMIT');
 let company=companyName(input.company),currentIndex=0,renameCount=0;
 const records:ChapterReplay[]=[],observedEffects:F1CampaignObservedEffect[]=[],pending:PendingEffect[]=[];
 const seen=new Map<string,string>();
 const renames:{requestId:string;before:string;after:string;chapter:string}[]=[];

 function open(index:number){
  const chapter=definition.chapters[index],derived=structuredClone(chapter.case);
  const previous=records.at(-1);
  if(previous){
   for(const key of chapter.carryMetrics)derived.scenario.initial[key]=previous.result.state.metrics[key];
   for(const key of chapter.carryResources)derived.resources[key]=previous.result.resources[key];
  }
  // All effects in a batch form one atomic chapter-entry transition. Finite
  // arithmetic is checked per effect; editorial bounds are checked on the result.
  for(let i=0;i<pending.length;){
   const effect=pending[i];
   if(effect.definition.atChapter!==chapter.id){i++;continue;}
   const before={...derived.scenario.initial};
   for(const [key,delta]of Object.entries(effect.definition.delta)){
    const value=derived.scenario.initial[key]+delta;
    check(Number.isFinite(value),'F1_CAMPAIGN_METRIC_OVERFLOW');derived.scenario.initial[key]=value;
   }
   observedEffects.push({key:effect.definition.id,causeChapter:effect.definition.fromChapter,causeSequence:effect.causeSequence,observedChapter:chapter.id,delta:{...effect.definition.delta},before,after:{...derived.scenario.initial}});
   pending.splice(i,1);
  }
  for(const [key,bound]of Object.entries(derived.metricBounds))check(derived.scenario.initial[key]>=bound.min&&derived.scenario.initial[key]<=bound.max,'F1_CAMPAIGN_METRIC_BOUND');
  const attempt:F1Envelope={scenarioId:derived.scenario.id,scenarioVersion:derived.scenario.version,rubricVersion:derived.rubricVersion,difficulty:derived.difficulty,company,actions:[]};
  const result=replayF1(derived,attempt);
  const record:ChapterReplay={id:chapter.id,stage:chapter.stage,definition:derived,attempt,result,companyAtOpen:company,companyAtCompletion:null};
  records.push(record);finish(record);
 }
 function finish(record:ChapterReplay){
  if(!record.result.state.finished||record.companyAtCompletion!==null)return;
  record.companyAtCompletion=company;
  for(const effect of definition.effects.filter(e=>e.fromChapter===record.id)){
   const event=record.result.state.events.find(e=>e.node===effect.node&&e.choice===effect.choice);
   if(event)pending.push({definition:effect,causeSequence:event.sequence});
  }
 }
 open(0);
 for(const action of input.actions){
  check(action&&typeof action==='object'&&['chapter_action','continue','rename'].includes(action.kind),'INVALID_F1_CAMPAIGN_ACTION');
  let requestId:string,print:string;
  if(action.kind==='chapter_action'){
   check(id(action.chapter),'INVALID_F1_CAMPAIGN_ACTION');
   const identity=f1ActionIdentity(action.action);requestId=identity.requestId;
   print=JSON.stringify([action.kind,action.chapter,identity.fingerprint]);
  }else{
   requestId=action.requestId;check(id(requestId),'INVALID_F1_CAMPAIGN_ACTION');
   if(action.kind==='continue')check(id(action.chapter),'INVALID_F1_CAMPAIGN_ACTION');
   // Validate company even on retry, and compare raw name as in other commands.
   else companyName(action.company);
   print=JSON.stringify([action.kind,action.kind==='continue'?action.chapter:action.company]);
  }
  if(seen.has(requestId)){check(seen.get(requestId)===print,'IDEMPOTENCY_CONFLICT');continue;}
  const active=records[currentIndex];
  if(action.kind==='rename'){
   check(++renameCount<=64,'F1_CAMPAIGN_RENAME_LIMIT');
   const after=companyName(action.company);renames.push({requestId,before:company,after,chapter:active.id});company=after;
   if(!active.result.state.finished){active.attempt.company=company;active.result=replayF1(active.definition,active.attempt);}
  }else if(action.kind==='continue'){
   check(active.result.state.finished&&currentIndex+1<definition.chapters.length&&definition.chapters[currentIndex+1].id===action.chapter,'F1_CAMPAIGN_INVALID_CONTINUATION');
   open(++currentIndex);
  }else{
   check(active.id===action.chapter,'F1_CAMPAIGN_STALE_CHAPTER');
   active.attempt.actions.push(structuredClone(action.action));
   active.result=replayF1(active.definition,active.attempt);finish(active);
  }
  seen.set(requestId,print);
 }
 const finished=currentIndex===definition.chapters.length-1&&records[currentIndex].result.state.finished;
 return {campaignId:definition.id,version:definition.version,company,finished,currentIndex,chapters:records,observedEffects,renames,
  // Pending effects and derived definitions are private replay state.
  pending:structuredClone(pending),
  progress:completion(records.filter(c=>c.result.state.finished).map(c=>c.id),definition.chapters.map(c=>c.id))};
}

/** No future titles, case definitions, unobserved effects, rubrics or request IDs. */
export function viewF1Campaign(definition:F1CampaignDefinition,input:F1CampaignEnvelope){
 const replay=replayF1Campaign(definition,input),current=replay.chapters[replay.currentIndex];
 return {campaignId:replay.campaignId,version:replay.version,company:replay.company,finished:replay.finished,
  progress:{...replay.progress},canContinue:current.result.state.finished&&!replay.finished,
  current:{id:current.id,stage:current.stage,journey:viewF1(current.definition,{...current.attempt,company:replay.company})},
  chapters:replay.chapters.map(c=>({id:c.id,stage:c.stage,finished:c.result.state.finished,companyAtOpen:c.companyAtOpen,companyAtCompletion:c.companyAtCompletion})),
  observedEffects:structuredClone(replay.observedEffects)};
}

/** Full campaign review needs completion plus live service authorization/policy.
 * Standalone compareF1 is not valid for a chapter with inherited initial state.
 */
export function debriefF1Campaign(definition:F1CampaignDefinition,input:F1CampaignEnvelope){
 const replay=replayF1Campaign(definition,input);check(replay.finished,'F1_CAMPAIGN_NOT_FINISHED');
 return {campaignId:replay.campaignId,version:replay.version,company:replay.company,requiresReview:true as const,grantsIndependentEvidence:false as const,
  chapters:replay.chapters.map(c=>({id:c.id,companyAtOpen:c.companyAtOpen,companyAtCompletion:c.companyAtCompletion,
   initialMetrics:{...c.definition.scenario.initial},initialResources:{...c.definition.resources},debrief:debriefF1(c.definition,c.attempt)})),
  observedEffects:structuredClone(replay.observedEffects)};
}
export type F1CampaignReplay=ReturnType<typeof replayF1Campaign>;
export type F1CampaignView=ReturnType<typeof viewF1Campaign>;
export type F1CampaignDebrief=ReturnType<typeof debriefF1Campaign>;
