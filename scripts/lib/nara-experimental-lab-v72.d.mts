export type LabScenario='clear'|'obstacle';
export type LabResult={version:72;scenario:LabScenario;tasks:{id:number;code:string;result:'hypothetical_pass'|'hypothetical_obstacle'|'pending'}[];evaluation:{status:string;objective:string;completed:number;expected:number;deviations:string[];proposals:string[];hypothetical:true;executionAuthorized:false;requiresHumanReview:true;actions:[]};executionAuthorized:false};
export function runExperimentalLabV72(input:{scenario:LabScenario;reasoning:unknown;answers:unknown;manifest:unknown}):LabResult;
