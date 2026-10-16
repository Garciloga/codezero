import type {DailyMeasure} from './engine.mjs';
export const BI_PAGE_SIZE:number;
export const BI_ROW_LIMIT:number;
export const BI_MAX_READ_PAGES:number;
export function normalizeBIValue(raw:unknown):number;
export function normalizeBIRow(raw:unknown,organizationId:string):DailyMeasure;
export type BICountedPage={rows:unknown[];count:number};
export function collectBIRows(fetchPage:(offset:number,size:number)=>Promise<unknown>,organizationId:string,options?:{maxRows?:number;pageSize?:number;requireCount?:boolean;maxPages?:number}):Promise<DailyMeasure[]>;
