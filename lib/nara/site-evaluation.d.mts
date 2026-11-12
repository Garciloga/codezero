export type ReviewedSiteCase = {
  id?:string;module:string;question:string;reviewed:true;publicOnly:true;
  expectedStatus:'grounded_excerpt'|'insufficient_evidence';
  expectedUrl?:string;expectedAnswerContains?:string;
};
export declare function evaluateSiteQuestions(
  pages:readonly {url:string;title:string;text:string}[],
  cases:readonly ReviewedSiteCase[],
  options?:{minimumForScore?:number}
):{
  evaluated:number;skippedUnreviewed:number;correct:number;
  falsePositive:number;missed:number;wrongSource:number;wrongPassage:number;
  accuracyPercent:number|null;sufficientCases:boolean;
  perModule:Array<{module:string;total:number;correct:number}>;
  failures:Array<{id:string;module:string;expectedStatus:string;actualStatus:string;actualSource:string|null}>;
  note:string;
};
