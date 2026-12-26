export const PRIORITY_WEIGHT:Readonly<Record<'low'|'normal'|'high'|'critical',number>>;
type H={status:string;from_user:string;to_user:string;created_by?:string|null};
type T={status:string;assignee_id?:string|null;created_by?:string|null;requires_approval:boolean};
type A={status:string;owner_id:string};
export function handoffActions(h:H,actorId:string,lead:boolean):string[];
export function taskActions(t:T,actorId:string,lead:boolean,opts?:{dependenciesDone?:boolean;subtasksDone?:boolean}):string[];
export function articleActions(a:A,actorId:string,lead:boolean,admin:boolean):string[];
export type DeadlineState='done'|'none'|'overdue'|'due_soon'|'on_track';
export function deadlineState(dueAt:string|null|undefined,opts?:{now?:number;soonDays?:number;done?:boolean}):DeadlineState;
export function complianceRate(tasks:{status:string;due_at?:string|null;completed_at?:string|null}[]):number|null;
export interface PulseRow{userId:string;name:string;open:number;load:number;overdue:number;blocked:number;pendingHandoffs:number;onboarding:number;absent:boolean;overloaded:boolean;}
export interface PulseAlert{kind:'overload'|'absent_with_work'|'blocked';userId:string;detail:Record<string,number>;}
export interface PulseRecommendation{from:string;to:string;reason:'absence'|'overload';}
export interface PulseResult{rows:PulseRow[];totals:{open:number;overdue:number;blocked:number;load:number;members:number;absent:number;compliance:number|null};alerts:PulseAlert[];recommendations:PulseRecommendation[];}
export function computePulse(input:{members:{user_id:string;display_name:string}[];tasks:any[];handoffs?:any[];onboardingTasks?:any[];absences?:{user_id:string;starts_on:string;ends_on:string}[];threshold?:number;now?:number}):PulseResult;
export function recommendSupport(rows:PulseRow[],threshold:number):PulseRecommendation[];
export function compareSnapshot(current:Record<string,number>,previous:Record<string,number>|null|undefined):Record<string,number>|null;
export type CoverageRisk='no_backup'|'all_absent'|'no_plan'|'no_knowledge';
export function coverageRisks(role:{holder_id?:string|null;backup_ids?:string[];substitution_plan?:string|null;knowledge_article_ids?:string[]},opts?:{absences?:{user_id:string;starts_on:string;ends_on:string}[];today?:string}):CoverageRisk[];
export function riskScore(role:{criticality:string},risks:string[]):number;
export function riskLevel(score:number):'high'|'medium'|'low'|'none';
export function onboardingProgress(tasks:{phase:string;done_at?:string|null}[]):{done:number;total:number;percent:number;phases:Record<'day1'|'d30'|'d60'|'d90',{done:number;total:number}>;ready:boolean};
export function articleFreshness(a:{status:string;review_due_at?:string|null},today?:string):string;
export function searchTerms(q:unknown):string[];
export function parseList(v:unknown,max?:number):string[];
export function parseWorkflowSteps(text:unknown):{title:string;priority:string;offset_days:number;requires_approval:boolean;depends_on:number[]}[];
export function parseOnboardingTasks(text:unknown):{title:string;phase:string;area:string;kind:string;requires_evidence:boolean;milestone_key?:string}[];
export const LINKABLE_MILESTONES:readonly string[];
export function availableMilestones(phase:string,usedKeys?:readonly (string|null)[]):string[];
export function toCsv(headers:string[],rows:Record<string,unknown>[]):string;
export function hoursBetween(a?:string|null,b?:string|null):number|null;
