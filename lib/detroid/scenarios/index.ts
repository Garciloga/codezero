import type {Scenario} from '../engine.ts';
import {DETROID_STAGES, FIRST_CHAPTER} from '../campaign.ts';
import {CHAPTER_02} from './chapter-02.ts';
import {CHAPTER_03} from './chapter-03.ts';
import {CHAPTER_04} from './chapter-04.ts';
import {CHAPTER_05} from './chapter-05.ts';
import {CHAPTER_06} from './chapter-06.ts';
import {CHAPTER_07} from './chapter-07.ts';
import {CHAPTER_08} from './chapter-08.ts';
import {CHAPTER_09} from './chapter-09.ts';
import {CHAPTER_10} from './chapter-10.ts';
import {CHAPTER_11} from './chapter-11.ts';
import {CHAPTER_12} from './chapter-12.ts';
import {CHAPTER_13} from './chapter-13.ts';
import {CHAPTER_14} from './chapter-14.ts';
import {CHAPTER_15} from './chapter-15.ts';
import {CHAPTER_16} from './chapter-16.ts';
import {CHAPTER_17} from './chapter-17.ts';
import {CHAPTER_18} from './chapter-18.ts';
import {CHAPTER_19} from './chapter-19.ts';
import {CHAPTER_20} from './chapter-20.ts';
import {CHAPTER_21} from './chapter-21.ts';
import {CHAPTER_22} from './chapter-22.ts';
import {CHAPTER_23} from './chapter-23.ts';
import {CHAPTER_24} from './chapter-24.ts';

/** Engine-valid content candidates. Only chapter 1 is served by Detroid today.
 * Integrator must add explicit authorization, scenario/version routing, policy and
 * translations before exposing chapters 2–24 to a client.
 */
export const DETROID_BATCH_01_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_02,CHAPTER_03,CHAPTER_04]);
export const DETROID_BATCH_02_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_05,CHAPTER_06,CHAPTER_07]);
export const DETROID_BATCH_03_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_08,CHAPTER_09,CHAPTER_10]);
export const DETROID_BATCH_04_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_11,CHAPTER_12,CHAPTER_13]);
export const DETROID_BATCH_05_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_14,CHAPTER_15,CHAPTER_16]);
export const DETROID_BATCH_06_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_17,CHAPTER_18,CHAPTER_19]);
export const DETROID_BATCH_07_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_20,CHAPTER_21,CHAPTER_22]);
export const DETROID_BATCH_08_SCENARIOS: readonly Scenario[] = Object.freeze([CHAPTER_23,CHAPTER_24]);
export const DETROID_AUTHORED_SCENARIOS: readonly Scenario[] = Object.freeze([FIRST_CHAPTER,...DETROID_BATCH_01_SCENARIOS,...DETROID_BATCH_02_SCENARIOS,...DETROID_BATCH_03_SCENARIOS,...DETROID_BATCH_04_SCENARIOS,...DETROID_BATCH_05_SCENARIOS,...DETROID_BATCH_06_SCENARIOS,...DETROID_BATCH_07_SCENARIOS,...DETROID_BATCH_08_SCENARIOS]);

/** Release inventory mirrors the owner-approved chapter manifest; access still requires server entitlement. */
export const DETROID_CHAPTER_INVENTORY = Object.freeze(DETROID_STAGES.flatMap((stage, stageIndex)=>
  stage.chapters.map((title,chapterIndex)=>{
    const chapterNumber=stageIndex*3+chapterIndex+1;
    return Object.freeze({
      chapterNumber,
      stageId:stage.id,
      title,
      state:chapterNumber===1?'active_sandbox':'released',
      scenarioId:DETROID_AUTHORED_SCENARIOS[chapterNumber-1]?.id??null,
      scenarioVersion:DETROID_AUTHORED_SCENARIOS[chapterNumber-1]?.version??null,
    } as const);
  })
));
