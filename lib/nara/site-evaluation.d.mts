export type ReviewedSiteCase = {
  id?:string;module:string;question:string;reviewed:boolean;publicOnly:true;
  expectedStatus:'grounded_excerpt'|'insufficient_evidence';
  expectedUrl?:string;acceptableUrls?:string[];expectedAnswerContains?:string;
  /** List completeness: every element must appear in the answer. */
  expectedAnswerContainsAll?:string[];
  /** Price question whose correct answer is the "no published price" notice. */
  expectedNoPublishedPrice?:boolean;
};
export declare function evaluateSiteQuestions(
  pages:readonly {url:string;title:string;text:string}[],
  cases:readonly ReviewedSiteCase[],
  options?:{minimumForScore?:number;includeUnreviewed?:boolean}
):{
  evaluated:number;skippedUnreviewed:number;correct:number;
  falsePositive:number;missed:number;wrongSource:number;wrongPassage:number;incomplete:number;
  accuracyPercent:number|null;sufficientCases:boolean;
  perModule:Array<{module:string;total:number;correct:number}>;
  failures:Array<{id:string;module:string;expectedStatus:string;actualStatus:string;actualSource:string|null;
    reason:''|'false_positive'|'missed'|'wrong_source'|'wrong_passage'|'incomplete'}>;
  provisional:boolean;
  metrics:{answerAccuracyPercent:number|null;sourceAccuracyPercent:number|null;answeredPercentOfGroundedExpected:number|null;correctAbstentionPercent:number|null;latencyMsMedian:number|null;latencyMsP95:number|null};
  note:string;
};
