export interface NaraResolvedCaseLesson {
  category:string;module:string;symptom:string;steps:readonly string[];resolution:string;
  digest:string;status:'pending_independent_editorial_review';inputProvenance:'manually-sanitized-case';
  mayAnswerCustomers:false;mayCreateOrCloseTicket:false;
}
export declare function screenNaraCaseLearningText(texts:unknown):readonly string[];
export declare function proposeNaraResolvedCaseLesson(input:unknown):Readonly<NaraResolvedCaseLesson>|null;
export declare function createNaraCaseLessonReview(lesson:NaraResolvedCaseLesson,review:unknown):Readonly<{digest:string;decision:'approve'|'reject';reviewerId:string;reviewedOn:string;publication:'requires-code-and-release-approval'}>|null;
export declare function summarizeNaraLearningCandidates(candidates:unknown):Readonly<{pending:number;invalid:number;duplicates:number;byModule:Readonly<Record<string,number>>}>|null;
