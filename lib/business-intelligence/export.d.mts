import type {BIReport} from './engine.mjs';
export function csvValue(input:unknown):string;
export function detailTable(report:BIReport):{headers:string[];rows:(string|number)[][]};
export function csvReport(report:BIReport):string;
export function summaryTable(report:BIReport):{headers:string[];rows:(string|number|null)[][]};
export function csvExecutiveSummary(report:BIReport):string;
export function trendTable(report:BIReport):{headers:string[];rows:(string|number)[][]};
export function csvTrendReport(report:BIReport):string;
export function xlsxReport(report:BIReport,scope?:'summary'|'detail'|'trend'):Buffer;

export function xlsxCell(value:string|number|null,ref:string):string;

/** Generic deterministic one-sheet XLSX writer for already-authorized rows. */
export function xlsxTable(records:(string|number|null)[][],options:{sheetName:string;widths:number[]}):Buffer;
