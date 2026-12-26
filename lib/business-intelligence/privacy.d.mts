import type {BIReport} from './engine.mjs';
export function liveSegmentsApproved(env:Record<string,string|undefined>,organizationId:string):boolean;
export function canReadSegment(query:{mode:'simulated'|'live';segment:string},approved:boolean):boolean;
export function canExportDetail(query:{mode:'simulated'|'live'},approved:boolean):boolean;
export function restrictReport(report:BIReport,approved:boolean):BIReport;

export function assertLiveReadModelV1<T extends {segment:string}>(rows:T[]):T[];

export function canReadBIOrganization(context:unknown,organizationId:string):boolean;
