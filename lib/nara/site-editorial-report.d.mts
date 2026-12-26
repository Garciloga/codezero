export type EditorialReport={
  generatedFrom:'public_pages_only';pages:number;
  missingTopics:{id:string;label:string;action:string}[];
  thinPages:{url:string;title:string;characters:number}[];
  duplicateTitles:string[][];
  unansweredReferenceQuestions:{id:string;module:string;actualStatus:string}[];note:string;
};
export declare function buildEditorialReport(
  pages:readonly {url:string;title:string;text:string;checkedAt?:string}[],
  options?:{failedCases?:readonly {id?:string;module:string;actualStatus:string}[];at?:Date}
):EditorialReport;
export declare function renderEditorialReport(report:EditorialReport,date:string):string;
