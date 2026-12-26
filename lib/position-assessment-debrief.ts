import type {PositionItem} from "./position-curriculum.ts";
import type {CompetencyKey} from "./competency-matrix.ts";

export const POSITION_DEBRIEF_VERSION = "position-exam-debrief-v1" as const;
export type LearningPhase = 7 | 30 | 90;
export type LearningPlanStep = {day: LearningPhase; activityKey: string; action: "review" | "practice" | "reassess"};
export type PositionAssessmentDebrief = {
  modelVersion: typeof POSITION_DEBRIEF_VERSION;
  scope: "single_position_exam";
  programKey: string;
  level: number;
  observedChoices: number;
  correctChoices: number;
  correctQuestionNumbers: number[];
  reviewQuestionNumbers: number[];
  reviewFeedback: {questionNumber: number; explanation: string}[];
  /** Topics covered by the exam, not validated levels or inferred strengths. */
  exploredCompetencies: CompetencyKey[];
  insufficientForProfessionalFit: true;
  steps: LearningPlanStep[];
};

/**
 * This is read-only feedback for a submitted, server-owned attempt. It does not
 * grade, certify, infer personality, or write new evidence. Return null when
 * the stored answer set does not match the original exam schema.
 */
export function buildPositionAssessmentDebrief(
 item: PositionItem,
 answers: unknown,
 lessons: readonly Pick<PositionItem,"key" | "level" | "lesson">[],
 locale: string,
): PositionAssessmentDebrief | null {
 if(item.type !== "exam" || item.decisions.length < 3 || !Array.isArray(answers))return null;
 if(answers.length !== item.decisions.length || !answers.every((v,i)=>
   Number.isInteger(v) && v >= 0 && v < item.decisions[i].options.length
 ))return null;
 const localized=item.application?.[locale]?.decisions ?? item.decisions;
 if(localized.length!==item.decisions.length)return null;
 const marks=item.decisions.map((q,i)=>Number(answers[i]===q.correct));
 const correctQuestionNumbers=marks.flatMap((v,i)=>v?[i+1]:[]);
 const reviewQuestionNumbers=marks.flatMap((v,i)=>v?[]:[i+1]);
 const orderedLessons=lessons.filter(row=>row.level===item.level).sort((a,b)=>(a.lesson??0)-(b.lesson??0));
 const first=orderedLessons[0]?.key ?? item.key;
 const second=orderedLessons[1]?.key ?? first;
 return {
  modelVersion:POSITION_DEBRIEF_VERSION,
  scope:"single_position_exam",
  programKey:item.position,level:item.level,
  observedChoices:marks.length,
  correctChoices:correctQuestionNumbers.length,
  correctQuestionNumbers,reviewQuestionNumbers,
  reviewFeedback:reviewQuestionNumbers.map(n=>({questionNumber:n,explanation:localized[n-1]?.feedback??""})),
  exploredCompetencies:[...new Set(item.source.competencies)],
  insufficientForProfessionalFit:true,
  steps:[
   {day:7,activityKey:first,action:"review"},
   {day:30,activityKey:second,action:"practice"},
   {day:90,activityKey:item.key,action:"reassess"},
  ],
 };
}

