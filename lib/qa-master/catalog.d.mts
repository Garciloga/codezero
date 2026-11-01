/** Nara QA Master - typed public module descriptor for server-side dashboard only. */
export type QAJourney={role:'learner'|'manager'|'owner'|'outsider';path:string;expect:'allow'|'deny';marker?:string};
export type QAModule={
 id:string;title:string;unit:readonly string[];journeys:readonly QAJourney[];
 requiresOrg:boolean;external:readonly string[];requiredAcceptance:readonly string[];
};
export declare const QA_PROJECT_REF:string;
export declare const QA_PERSONAS:readonly QAJourney['role'][];
export declare const QA_MODULES:readonly QAModule[];
export declare function findModule(id:string):QAModule|null;
export declare function resolveJourneyPath(journey:QAJourney,orgA:string|null):string;
export declare function summarizeChecks(checks:readonly {id:string;status:string}[],requirements:readonly string[]):{
 status:'PASS'|'FAIL'|'BLOCKED';pass:number;fail:number;blocked:number;missingEvidence:string[]
};
