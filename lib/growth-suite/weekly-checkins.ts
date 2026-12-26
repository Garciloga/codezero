export function currentGrowthWeek(acceptedAt:string,now=Date.now()){
 const t=Date.parse(acceptedAt);
 if(!Number.isFinite(t)||t>now)return 0;
 return Math.min(13,Math.floor((now-t)/(7*86400000))+1);
}
export function growthCheckinInput(f:{reflection:unknown;blocker:unknown;next:unknown;share:unknown}){
 const reflection=String(f.reflection??'').trim(),blocker=String(f.blocker??'').trim(),next_action=String(f.next??'').trim();
 if(reflection.length<10||reflection.length>2000||blocker.length>500||next_action.length<10||next_action.length>600)return null;
 return {reflection,blocker,next_action,shared_with_manager:f.share==='yes'};
}

/** The 13-week window starts at the *first employee acceptance*, not a later
 * amended plan.updated_at. Keep existing week entries stable across revisions. */
export function growthPlanAcceptedAt(plan:{history:unknown;updated_at:string;created_at:string}){
 const list=Array.isArray(plan.history)?plan.history:[];
 const first=list.find((x:unknown)=>Boolean(x&&typeof x==='object'&&(x as {action?:unknown}).action==='accept'&&
 typeof (x as {at?:unknown}).at==='string'&&Number.isFinite(Date.parse((x as {at:string}).at))));
 return first?.at??plan.updated_at??plan.created_at;
}
