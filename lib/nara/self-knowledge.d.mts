export declare const MIN_VOTES_FOR_RATE:20;
export declare const STALE_AFTER_DAYS:30;
export type IndexSummary={pages:number;guidePages:number;guideTopics:string[];otherTopics:string[];lastCheckedAt:string|null;stalePages:number};
export type FeedbackSummary={helpful:number;notHelpful:number;total:number;days:number;rate:number|null};
export declare function summarizeIndex(rows:unknown,options?:{now?:number}):IndexSummary;
export declare function summarizeFeedback(rows:unknown,options?:{now?:number;days?:number}):FeedbackSummary;
export declare function summarizeGaps(rows:unknown,options?:{min?:number;limit?:number}):{text:string;times:number}[];
export declare function describeKnowledge(kind:'sabes'|'no_sabes',input:{index:IndexSummary;feedback:FeedbackSummary;gaps?:{text:string;times:number}[]}):{answer:string;facts:Record<string,unknown>};
export declare function selfKnowledgeIntent(normalized:string):'sabes'|'no_sabes'|null;
