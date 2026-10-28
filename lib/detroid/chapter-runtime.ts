import {FIRST_CHAPTER,DETROID_STAGES} from './campaign.ts';
import {DETROID_AUTHORED_SCENARIOS} from './scenarios/index.ts';
import {DETROID_ENDING_GATES} from './scenarios/ending-gates.ts';
import {validateScenario,type Scenario} from './engine.ts';

export type ChapterRelease={chapter:number;scenarioId:string;version:number;title:string;stageId:string;status:'released'|'pending_human_approval'};
/** Publication is a code-reviewed manifest, never a request/environment claim.
 * Chapter 1 retains v1. Candidate chapters use v2 for conditional endings;
 * original v1 scenarios remain untouched for historical reconstruction. */
export const CHAPTER_RELEASES:readonly ChapterRelease[]=Object.freeze(DETROID_AUTHORED_SCENARIOS.map((s,i)=>Object.freeze({
 chapter:i+1,scenarioId:s.id,version:i===0?s.version:2,title:DETROID_STAGES[Math.floor(i/3)].chapters[i%3],
 stageId:DETROID_STAGES[Math.floor(i/3)].id,status:i===0?'released' as const:'pending_human_approval' as const,
})));
export function runtimeChapter(id:string,version:number):Scenario|null{
 const source=DETROID_AUTHORED_SCENARIOS.find(s=>s.id===id);if(!source)return null;
 if(version===source.version)return structuredClone(source);
 if(source.id===FIRST_CHAPTER.id||version!==2)return null;
 const gate=DETROID_ENDING_GATES[source.id];if(!gate)throw Error('ENDING_POLICY_UNAVAILABLE');
 const s=structuredClone(source);s.version=2;
 const node=s.nodes.find(n=>n.id===gate.decisionNode);if(!node)throw Error('ENDING_POLICY_UNAVAILABLE');
 for(const c of node.choices)if(c.next===gate.strongEnding)c.minimumMetrics={evidence:gate.minEvidence};
 validateScenario(s);return s;
}
export function accessibleChapters(plan:string,role:string,releases:readonly ChapterRelease[]=CHAPTER_RELEASES){
 const entitled=['starter','pro','enterprise'].includes(plan)||['owner','admin'].includes(role);
 if(!entitled)return [];
 // Starter is always one chapter, including an administrator with a Starter plan.
 return releases.filter(r=>r.status==='released'&&(plan!=='starter'||r.chapter===1));
}
