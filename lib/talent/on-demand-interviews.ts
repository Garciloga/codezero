/** Safe scheduled interviews for consented On Demand Talent profiles. */
export type TalentMeetingProvider='google_meet'|'microsoft_teams'|'zoom';
export type TalentInterviewInput={
 provider:TalentMeetingProvider;
 meeting_url:string;
 start_at:string;
 end_at:string;
 owner_note:string;
};
const hosts:Record<TalentMeetingProvider,(host:string)=>boolean>={
 google_meet:host=>host==='meet.google.com',
 microsoft_teams:host=>['teams.microsoft.com','teams.live.com','teams.cloud.microsoft','teams.microsoft.us'].includes(host),
 zoom:host=>host==='zoom.us'||host.endsWith('.zoom.us')||host==='zoomgov.com'||host.endsWith('.zoomgov.com'),
};
const offset=/^(?:\d{4}-\d{2}-\d{2})T(?:\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
export function parseTalentInterview(input:unknown,nowMs=Date.now()):TalentInterviewInput|null{
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;
 if(!['provider','meetingUrl','startAt','endAt','note'].every(k=>Object.prototype.hasOwnProperty.call(r,k)))return null;
 if(Object.keys(r).some(k=>!['provider','meetingUrl','startAt','endAt','note'].includes(k)))return null;
 const provider=r.provider as TalentMeetingProvider;
 if(typeof provider!=='string'||!Object.prototype.hasOwnProperty.call(hosts,provider))return null;
 if(typeof r.meetingUrl!=='string'||r.meetingUrl.length>800)return null;
 let url:URL;
 try{url=new URL(r.meetingUrl.trim());}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts[provider](url.hostname.toLowerCase()))return null;
 if(typeof r.startAt!=='string'||typeof r.endAt!=='string'||!offset.test(r.startAt)||!offset.test(r.endAt))return null;
 const startMs=Date.parse(r.startAt),endMs=Date.parse(r.endAt);
 if(!Number.isFinite(startMs)||!Number.isFinite(endMs)||startMs<=nowMs+5*60_000||
    startMs>nowMs+180*86_400_000||endMs-startMs<15*60_000||endMs-startMs>3*60*60_000)return null;
 if(typeof r.note!=='string'||r.note.length>800)return null;
 return {provider,meeting_url:url.toString(),start_at:new Date(startMs).toISOString(),
  end_at:new Date(endMs).toISOString(),owner_note:r.note.trim()};
}
