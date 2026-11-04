export type MeetingState='proposed'|'accepted'|'completed'|'cancelled';
export type Meeting={id:string;organization_id:string;employee_id:string;manager_id:string;created_by:string;starts_at:string;status:MeetingState;agenda:string;agreements:string;meeting_url:string;revision:number;created_at:string;updated_at:string};
export function nextOneOnOneAction(item:Meeting,actor:string,action:string){
 if(!['proposed','accepted'].includes(item.status)||!Number.isSafeInteger(item.revision)||item.revision<1)return false;
 if(![item.employee_id,item.manager_id].includes(actor))return false;
 if(action==='cancel')return true;
 if(action==='accept')return item.status==='proposed'&&item.created_by!==actor;
 if(action==='set_agreements')return item.status==='accepted'&&item.manager_id===actor;
 if(action==='set_link')return item.status==='proposed'||item.status==='accepted';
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

/** Only HTTPS public URLs. Kept separate from agenda so participants may change it
 * without rewriting a private conversation. An empty value removes the link. */
export function parseMeetingUrl(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const raw=value.trim();
 if(!raw)return '';
 if(raw.length>3000||/[\u0000-\u001f\u007f]/.test(raw))return null;
 try{
  const url=new URL(raw);
  const host=url.hostname.toLowerCase();
  if(url.protocol!=='https:'||url.username||url.password||!host.includes('.')||
     !/[a-z]/i.test(host)||url.port||host==='localhost'||
     /\.(localhost|local|internal|test|invalid)$/.test(host)||
     /^\d+(\.\d+){3}$/.test(host)||host.includes(':')||
     url.href.length>3000)return null;
  return url.href;
 }catch{return null;}
}
export function meetingProviderLabel(url:string){
 const host=new URL(url).hostname.toLowerCase();
 if(host==='meet.google.com')return 'Google Meet';
 if(host==='teams.microsoft.com'||host==='teams.live.com')return 'Microsoft Teams';
 if(host==='zoom.us'||host.endsWith('.zoom.us'))return 'Zoom';
 if(host==='meet.jit.si')return 'Jitsi Meet';
 if(host==='webex.com'||host.endsWith('.webex.com'))return 'Webex';
 return 'Videollamada externa';
}
