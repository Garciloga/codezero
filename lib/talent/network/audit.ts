import {createHash} from 'node:crypto';
export type AuditEvent={at:string;actor:string;action:string;subject:string;detail?:Record<string,string|number|boolean|null>;prev:string;hash:string};
/** Auditoría de accesos y cambios encadenada por hash (manipulación detectable). */
export function appendAudit(log:AuditEvent[],e:{actor:string;action:string;subject:string;detail?:AuditEvent['detail']},now=new Date()):AuditEvent{
 const prev=log.at(-1)?.hash??'genesis';
 const base={at:now.toISOString(),actor:e.actor,action:e.action,subject:e.subject,detail:e.detail??{},prev};
 const ev={...base,hash:createHash('sha256').update(JSON.stringify(base)).digest('hex')};
 log.push(ev);return ev;
}
export function verifyAudit(log:AuditEvent[]){
 let prev='genesis';
 for(const ev of log){const {hash,...base}=ev;if(base.prev!==prev||createHash('sha256').update(JSON.stringify(base)).digest('hex')!==hash)return false;prev=hash;}
 return true;
}
