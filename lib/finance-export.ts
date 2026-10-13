/**
 * Fixed-column CSV, with formula injection defenses for spreadsheet viewers.
 * This does not provide bank integration or fiscal verification.
 */
export const FINANCE_EXPORT_COLUMNS={
 entries:['operation_date','kind','description','amount_net','iva_rate','iva_amount','iva_creditable','retention_code','withheld_isr','withheld_iva','status'],
 obligations:['due_date','direction','counterparty','description','amount_total','amount_paid','state'],
 payments:['paid_on','obligation_id','amount','request_key','created_at']
} as const;
export type FinanceDataset=keyof typeof FINANCE_EXPORT_COLUMNS;
export function validExportRequest(dataset:string,period:string):dataset is FinanceDataset {
 return Object.prototype.hasOwnProperty.call(FINANCE_EXPORT_COLUMNS,dataset)&&
 /^\d{4}-(0[1-9]|1[0-2])$/.test(period)&&Number(period.slice(0,4))>=2000&&Number(period.slice(0,4))<=2100;
}
export function nextFinanceMonth(period:string){
 const [y,m]=period.split('-').map(Number);
 return new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
}
function csvCell(value:unknown){
 let s=value===null||value===undefined?'':String(value);
 s=s.replace(/[\r\n\u0000-\u001f\u007f]/g,' ');
 if(/^\s*[=+\-@]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
export function buildFinanceCsv(dataset:FinanceDataset,rows:ReadonlyArray<Record<string,unknown>>){
 const cols=FINANCE_EXPORT_COLUMNS[dataset];
 return '\uFEFF'+cols.join(',')+'\r\n'+rows.map(row=>cols.map(c=>csvCell(row[c])).join(',')).join('\r\n')+(rows.length?'\r\n':'');
}
