export function scheduleUTC(value:string,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
 const ms=Date.parse(value+':00Z');
 if(!Number.isFinite(ms)||ms<now+3600000||ms>now+180*86400000||new Date(ms).toISOString().slice(0,16)!==value)return null;
 return new Date(ms).toISOString();
}
export function validCampaignTargets(values:readonly string[],allowed:readonly string[]){
 const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const unique=[...new Set(values)];
 return unique.length>0&&unique.length<=50&&unique.every(x=>id.test(x)&&allowed.includes(x))?unique:null;
}
