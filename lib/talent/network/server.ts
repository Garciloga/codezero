import 'server-only';
import {createAdminSupabase} from '../../admin';
import {appendAudit,type AuditEvent} from './audit.ts';
import type {Candidate} from './model.ts';
type Admin=ReturnType<typeof createAdminSupabase>;
/** Persiste un evento de auditoría encadenado al último hash guardado. */
export async function recordTalentAudit(admin:Admin,e:{actor:string;action:string;subject:string;detail?:AuditEvent['detail']}){
 const last=await admin.from('talent_network_audit_events').select('at,actor,action,subject,detail,prev,hash').order('id',{ascending:false}).limit(1);
 const log=(last.data??[]) as AuditEvent[];
 const ev=appendAudit(log,e);
 return admin.from('talent_network_audit_events').insert(ev);
}
export async function loadCandidates(admin:Admin,limit=2000){
 const r=await admin.from('talent_network_candidates').select('id,display_name,email_hash,phone_hash,skills,source,source_id,partner_id,consents,status,passive,alumni,last_activity_at').neq('status','suppressed').order('created_at',{ascending:false}).limit(limit);
 if(r.error)throw Error('TALENT_DATA_UNAVAILABLE');
 return (r.data??[]) as Candidate[];
}
