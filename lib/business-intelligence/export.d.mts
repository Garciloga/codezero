import type {BIReport} from './engine.mjs';
export function csvValue(input:unknown):string;
export function csvReport(report:BIReport):string;
export function xlsxReport(report:BIReport):Buffer;
