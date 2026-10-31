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
