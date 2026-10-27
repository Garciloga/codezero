import type {Scenario} from '../engine.ts';
import {DETROID_STAGES, FIRST_CHAPTER} from '../campaign.ts';
import {CHAPTER_02} from './chapter-02.ts';
import {CHAPTER_03} from './chapter-03.ts';
import {CHAPTER_04} from './chapter-04.ts';

/** Engine-valid content candidates. Only chapter 1 is served by Detroid today.
 * Integrator must add explicit authorization, scenario/version routing, policy and
 * translations before exposing chapters 2–4 to a client.
 */
export const DETROID_BATCH_01_SCENARIOS: readonly Scenario[] = [CHAPTER_02,CHAPTER_03,CHAPTER_04];
export const DETROID_AUTHORED_SCENARIOS: readonly Scenario[] = [FIRST_CHAPTER,...DETROID_BATCH_01_SCENARIOS];

/** Inventory is editorial progress, NOT product availability or certification. */
export const DETROID_CHAPTER_INVENTORY = DETROID_STAGES.flatMap((stage, stageIndex)=>
  stage.chapters.map((title,chapterIndex)=>{
    const chapterNumber=stageIndex*3+chapterIndex+1;
    return {
      chapterNumber,
      stageId:stage.id,
      title,
      state:chapterNumber===1?'active_sandbox':chapterNumber<=4?'candidate_unwired':'editorial_only',
      scenarioId:DETROID_AUTHORED_SCENARIOS[chapterNumber-1]?.id??null,
      scenarioVersion:DETROID_AUTHORED_SCENARIOS[chapterNumber-1]?.version??null,
    } as const;
  })
);
