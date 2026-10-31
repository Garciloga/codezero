export type MentoringPair={id:string;organization_id:string;mentor_id:string;mentee_id:string;mentor_accepted_at:string|null;mentee_accepted_at:string|null;ended_at:string|null};
export type MentoringSession={id:string;organization_id:string;pair_id:string;created_by:string;scheduled_at:string;agenda:string;state:'proposed'|'accepted'|'completed'|'cancelled';summary:string;revision:number};
export function activeMentoringPair(p:MentoringPair,actor:string,org:string){
 return p.organization_id===org&&[p.mentor_id,p.mentee_id].includes(actor)&&
  Boolean(p.mentor_accepted_at)&&Boolean(p.mentee_accepted_at)&&!p.ended_at&&p.mentor_id!==p.mentee_id;
}
export function mentoringSessionActionAllowed(p:MentoringPair,s:MentoringSession,actor:string,action:string){
 if(!activeMentoringPair(p,actor,s.organization_id)||s.pair_id!==p.id||!Number.isSafeInteger(s.revision)||s.revision<1)return false;
 if(action==='cancel')return s.state==='proposed'||s.state==='accepted';
 if(action==='accept')return s.state==='proposed'&&actor!==s.created_by;
 if(action==='summarize')return s.state==='accepted'&&actor===p.mentor_id;
 if(action==='complete')return s.state==='accepted'&&actor===p.mentee_id&&s.summary.trim().length>=10;
 return false;
}
export function mentoringSessionDate(value:string,now=Date.now()){
 if(!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(value))return null;
 const parsed=Date.parse(value+':00Z');
 return Number.isFinite(parsed)&&parsed>=now+60*60*1000&&parsed<=now+90*86400000&&
  new Date(parsed).toISOString().slice(0,16)===value?new Date(parsed).toISOString():null;
}
