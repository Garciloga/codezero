export type MeetingState='proposed'|'accepted'|'completed'|'cancelled';
export type Meeting={id:string;organization_id:string;employee_id:string;manager_id:string;created_by:string;starts_at:string;status:MeetingState;agenda:string;agreements:string;revision:number;created_at:string;updated_at:string};
export function nextOneOnOneAction(item:Meeting,actor:string,action:string){
 if(!['proposed','accepted'].includes(item.status)||!Number.isSafeInteger(item.revision)||item.revision<1)return false;
 if(![item.employee_id,item.manager_id].includes(actor))return false;
 if(action==='cancel')return true;
 if(action==='accept')return item.status==='proposed'&&item.created_by!==actor;
 if(action==='set_agreements')return item.status==='accepted'&&item.manager_id===actor;
 if(action==='complete')return item.status==='accepted'&&item.employee_id===actor&&item.agreements.trim().length>=10;
 return false;
}
export function oneOnOneDate(iso:string,now=Date.now()){
 const input=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)?iso+':00Z':iso;
 const ms=Date.parse(input);
 if(!Number.isFinite(ms)||ms<now+60*60*1000||ms>now+180*86400000)return null;
 if(input.endsWith('Z')&&new Date(ms).toISOString().slice(0,16)!==input.slice(0,16))return null;
 return new Date(ms).toISOString();
}
