import {CHAPTER_RELEASES,runtimeChapter} from './chapter-runtime.ts';
import {advance,choiceEligible,replay,type Command,type Scenario} from './engine.ts';

/** Deterministic, read-only QA showcase. Does not persist academic records. */
export const QA_SHOWCASE_DONE=19;
export function previewPath(s:Scenario,chapter:number){
 let state=replay(s,[]),commands:Command[]=[];
 const max=chapter<=QA_SHOWCASE_DONE?s.nodes.length:chapter===20?1:0;
 for(let step=0;step<max&&!state.finished;step++){
  const node=s.nodes.find(n=>n.id===state.node);
  if(!node)throw Error('QA_PREVIEW_NODE_MISSING');
  const choices=node.choices.filter(c=>choiceEligible(c,state.metrics));
  if(!choices.length)throw Error('QA_PREVIEW_NO_ELIGIBLE_CHOICE_'+chapter);
  const choice=choices[(chapter*7+step*11)%choices.length];
  const cmd:Command={
   requestId:'demo_'+chapter+'_'+step,node:node.id,choice:choice.id,
   reason:'Recorrido sintético: contraste de riesgos, necesidades, alternativas y efectos.',
   confidence:62+(chapter+step)%28,assistance:step===0&&chapter<5?'guided':'independent'
  };
  commands.push(cmd);
  state=advance(s,state,cmd);
 }
 if(chapter<=QA_SHOWCASE_DONE&&!state.finished)throw Error('QA_PREVIEW_COMPLETION_MISMATCH_'+chapter);
 if(chapter===20&&state.finished)throw Error('QA_PREVIEW_PROGRESS_MISMATCH');
 return {state,commands};
}
export function showcaseChapters(){
 return CHAPTER_RELEASES.filter(c=>c.status==='released').map(ch=>{
  const scenario=runtimeChapter(ch.scenarioId,ch.version);
  if(!scenario)throw Error('QA_PREVIEW_SCENARIO_MISSING_'+ch.chapter);
  return {release:ch,scenario,...previewPath(scenario,ch.chapter)};
 });
}
