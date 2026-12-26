export type CorporateProjectState='assigned'|'submitted'|'approved'|'changes_requested'|'cancelled';
export type CorporateProject={id:string;organization_id:string;assigned_by:string;assigned_to:string;title:string;brief:string;due_at:string;evidence:string;review_note:string;state:CorporateProjectState;revision:number;created_at:string;updated_at:string};
export function projectTransition(p:CorporateProject,actor:string,action:string){
 if(!Number.isSafeInteger(p.revision)||p.revision<1)return false;
 if(action==='submit')return actor===p.assigned_to&&['assigned','changes_requested'].includes(p.state);
 if(action==='approve'||action==='changes_requested')return actor===p.assigned_by&&p.state==='submitted'&&p.evidence.trim().length>=10;
 if(action==='cancel')return actor===p.assigned_by&&['assigned','changes_requested'].includes(p.state);
 return false;
}
export function validProjectDraft(title:string,brief:string,due:string,now=Date.now()){
 const date=Date.parse(due+'T12:00:00Z');
 return title.trim().length>=5&&title.trim().length<=120&&brief.trim().length>=10&&brief.trim().length<=4000&&
  /^\d{4}-\d{2}-\d{2}$/.test(due)&&Number.isFinite(date)&&date>=now+86400000&&date<=now+366*86400000;
}
