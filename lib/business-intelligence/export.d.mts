import type {BIReport} from './engine.mjs';
export function csvValue(input:unknown):string;
export function csvReport(report:BIReport):string;
export function summaryTable(report:BIReport):{headers:string[];rows:(string|number|null)[][]};
export function csvExecutiveSummary(report:BIReport):string;
export function xlsxReport(report:BIReport,scope?:'summary'|'detail'):Buffer;

export function xlsxCell(value:string|number|null,ref:string):string;
