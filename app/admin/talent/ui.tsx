import type {ReactNode} from 'react';
import {resultMessage} from '../../../lib/talent/crm/actions';

export const mxn=(cents:number|null)=>cents==null?'—':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(cents/100);
export function Result({code}:{code?:string}){
 if(!code)return null;
 return <p role="status" className={code==='saved'?'pill':'pill warn'} data-result={code}>{resultMessage(code)}</p>;
}
/** Form posting to the talent endpoint; hidden fields carry tenant, entity, version and return path. */
export function ActionForm({action,hidden={},returnTo,children,className,label}:{action:string;hidden?:Record<string,string|number|null|undefined>;returnTo:string;children?:ReactNode;className?:string;label?:string}){
 return <form action="/api/admin/talent" method="post" className={className} aria-label={label}>
  <input type="hidden" name="action" value={action}/>
  <input type="hidden" name="return_to" value={returnTo}/>
  {Object.entries(hidden).map(([k,v])=>v==null?null:<input key={k} type="hidden" name={k} value={String(v)}/>)}
  {children}
 </form>;
}
export function Timeline({events}:{events:{id:string;action:string;at:string;actor_id:string;data:Record<string,unknown>}[]}){
 if(!events.length)return <p className="muted">Sin eventos.</p>;
 return <ol className="talent-timeline" aria-label="Línea de tiempo auditable">{events.slice(0,60).map(e=><li key={e.id}>
  <time dateTime={e.at}>{e.at.slice(0,16).replace('T',' ')}</time> · <code>{e.action}</code>
  {'from' in e.data&&<> · {String(e.data.from)} → {String(e.data.to)}</>}
  {typeof e.data.reason==='string'&&<> · «{e.data.reason}»</>}
  {Array.isArray(e.data.fields)&&e.data.fields.length>0&&<> · {(e.data.fields as string[]).join(', ')}</>}
  <small className="muted"> · actor {e.actor_id.slice(0,8)}</small>
 </li>)}</ol>;
}
