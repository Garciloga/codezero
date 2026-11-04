import {showcaseChapters, QA_SHOWCASE_DONE} from './qa-showcase-traces.ts';

export type MarianaPerspective = 'individual'|'leader'|'enterprise';
export type MarianaStatus = 'completed'|'in_progress'|'pending';
export type MarianaChoice = {
 id:string;label:string;next:string;deferred:string[];delta:Record<string,number>;
};
export type MarianaNode = {
 id:string;title:string;terminal:boolean;choices:MarianaChoice[];
};
export type MarianaChapter = {
 number:number;title:string;stage:string;status:MarianaStatus;
 nodes:MarianaNode[];start:string;
 selected:Record<string,string>;
 visited:string[];
 events:{node:string;choice:string;sequence:number;deferred:number;
  delta:Record<string,number>}[];
 decisions:number;deferred:number;riskChange:number|null;
};
export type MarianaShowcase = {
 chapters:MarianaChapter[];
 periods:readonly string[];
 heatRows:{id:string;title:string;values:number[]}[];
 totalDecisions:number;totalDeferred:number;
 completed:number;total:number;
};

/**
 * Owner-only private showcase fixture. Every choice and causal link is read
 * from the actual PRISMA scenarios; every action is replayed by the engine.
 * Heat values measure demo *practice activity*, not professional aptitude.
 * Do not use this fixture for employee ratings, HR decisions or certificates.
 */
export function marianaShowcaseData():MarianaShowcase {
 const chapters=showcaseChapters().map(({release,scenario,state}):MarianaChapter=>{
  const events=state.events.map(e=>({
   node:e.node,choice:e.choice,sequence:e.sequence,deferred:e.triggered.length,
   delta:Object.fromEntries(Object.keys(e.after).filter(k=>e.after[k]!==e.before[k])
    .map(k=>[k,e.after[k]-e.before[k]]))
  }));
  const selected=Object.fromEntries(events.map(e=>[e.node,e.choice]));
  return {
   number:release.chapter,title:release.title,stage:release.stageId,
   status:release.chapter<=QA_SHOWCASE_DONE?'completed':
    release.chapter===QA_SHOWCASE_DONE+1?'in_progress':'pending',
   start:scenario.start,
   nodes:scenario.nodes.map(node=>({
    id:node.id,title:node.title,terminal:!!node.terminal,
    choices:node.choices.map(c=>({id:c.id,label:c.label,next:c.next,
     deferred:(c.later??[]).map(e=>e.at),delta:{...c.delta}}))
   })),
   selected,visited:events.map(e=>e.node),
   events,decisions:events.length,
   deferred:events.reduce((n,e)=>n+e.deferred,0),
   riskChange:typeof state.metrics.risk==='number'&&typeof scenario.initial.risk==='number'
    ?state.metrics.risk-scenario.initial.risk:null
  };
 });
 const periods=['Abr','May','Jun','Jul','Ago','Sep','Oct'];
 const skills=[
  ['understand','Comprender contexto'],
  ['diagnose','Diagnóstico'],
  ['prioritize','Priorización'],
  ['execute','Ejecución y verificación'],
  ['coordinate','Coordinación'],
  ['consequences','Gestión de consecuencias'],
  ['explore','Exploración profesional'],
  ['demonstrate','Demostración integrada'],
 ] as const;
 const heatRows=skills.map(([id,title])=>({
  id,title,values:periods.map((_,index)=>
   chapters.filter(c=>c.status==='completed'&&c.stage===id&&Math.floor((c.number-1)/3)===index)
    .reduce((n,c)=>n+c.decisions,0))
 }));
 return {
  chapters,periods,heatRows,
  totalDecisions:chapters.filter(c=>c.status==='completed').reduce((n,c)=>n+c.decisions,0),
  totalDeferred:chapters.filter(c=>c.status==='completed').reduce((n,c)=>n+c.deferred,0),
  completed:chapters.filter(c=>c.status==='completed').length,
  total:chapters.length
 };
}
