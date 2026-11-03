import {appendAudit,type AuditEvent} from './audit.ts';
import {withdrawConsent} from './consent.ts';
import {cancelForCandidate,type OutreachTask} from './outreach.ts';
import {searchTalent,partnerView,type SearchQuery} from './search.ts';
import type {Candidate,Partner,Purpose} from './model.ts';
/** Servicio en memoria que orquesta revocación, supresión y auditoría de accesos (base para tests y para la capa SQL). */
export class TalentNetwork{
 candidates:Candidate[]=[];tasks:OutreachTask[]=[];suppression=new Set<string>();audit:AuditEvent[]=[];
 clock:()=>Date;
 constructor(clock:()=>Date=()=>new Date()){this.clock=clock;}
 search(actor:string,q:SearchQuery){const hits=searchTalent(this.candidates,q,this.clock());appendAudit(this.audit,{actor,action:'search',subject:'pool',detail:{skills:(q.skills??[]).join(','),results:hits.length}},this.clock());return hits;}
 view(actor:string,id:string){const c=this.candidates.find(x=>x.id===id);appendAudit(this.audit,{actor,action:'view',subject:id,detail:{found:!!c}},this.clock());if(!c||c.status==='suppressed')return null;const {attributes:_a,...safe}=c;return safe;}
 partnerSearch(partner:Partner,q:SearchQuery){
  try{const r=partnerView(partner,this.candidates,q,this.clock());appendAudit(this.audit,{actor:'partner:'+partner.id,action:'partner_search',subject:'pool',detail:{results:r.length}},this.clock());return r;}
  catch(e){appendAudit(this.audit,{actor:'partner:'+partner.id,action:'partner_denied',subject:'pool',detail:{reason:(e as Error).message}},this.clock());throw e;}
 }
 revoke(actor:string,id:string,purpose:Purpose|'all'){
  const c=this.candidates.find(x=>x.id===id);if(!c)throw Error('NOT_FOUND');
  c.consents=withdrawConsent(c.consents,purpose,this.clock());
  if(purpose==='all'||purpose==='contact')this.tasks=cancelForCandidate(this.tasks,id);
  appendAudit(this.audit,{actor,action:'consent_withdrawn',subject:id,detail:{purpose}},this.clock());
 }
 /** Suppression list: conserva solo hashes para impedir reimportación/contacto; borra datos personales. */
 suppress(actor:string,id:string){
  const c=this.candidates.find(x=>x.id===id);if(!c)throw Error('NOT_FOUND');
  for(const h of [c.email_hash,c.phone_hash])if(h)this.suppression.add(h);
  Object.assign(c,{status:'suppressed',display_name:'Suprimido',skills:[],attributes:undefined,consents:withdrawConsent(c.consents,'all',this.clock())});
  this.tasks=cancelForCandidate(this.tasks,id);
  appendAudit(this.audit,{actor,action:'suppressed',subject:id},this.clock());
 }
}
