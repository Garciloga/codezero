import {isUuid} from './workspace-sandbox.ts';
export type CompanyLifecycleHistoryQuery={page:number;action:'all'|'offboard'|'reactivate'};
export function parseCompanyLifecycleHistoryQuery(query:{page?:unknown;action?:unknown}):CompanyLifecycleHistoryQuery|null{
 const page=query.page===undefined?1:typeof query.page==='string'&&/^[1-9]\d{0,5}$/.test(query.page)?Number(query.page):0;
 const action=query.action===undefined?'all':query.action;
 if(!page||!['all','offboard','reactivate'].includes(action as string))return null;
 return {page,action:action as CompanyLifecycleHistoryQuery['action']};
}
export function companyLifecycleHistoryHref(org:string,query:CompanyLifecycleHistoryQuery):string{
 if(!isUuid(org)||!parseCompanyLifecycleHistoryQuery({page:String(query.page),action:query.action}))throw Error('INVALID_HISTORY_QUERY');
 const params=new URLSearchParams({action:query.action,page:String(query.page)});
 return `/teams/${org}/lifecycle/history?${params}`;
}
export function companyLifecycleAuditReason(metadata:unknown):string|null{
 if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))return null;
 const reason=(metadata as Record<string,unknown>).reason;
 return typeof reason==='string'&&reason.trim()?reason.slice(0,500):null;
}
