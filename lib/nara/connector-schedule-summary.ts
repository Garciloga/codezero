/**
 * Owner-only read-side summary of ChatGPT connector observations. Never a
 * provider-complete inventory, dispatch receipt, authorization, or handover.
 * Distinct latest post states and a bounded 100-row view are mandatory.
 */
import {mexicoWeekStart} from "./weekly-calendar.ts";

type Row=Record<string,unknown>;
export type NetworkSummary=Readonly<{
  provider:"buffer"|"metricool";
  channel:"linkedin"|"facebook"|"instagram"|"tiktok";
  accountIdentity:string;
  scheduledCurrentWeek:number;
  scheduledNextWeek:number;
  publishedCurrentWeek:number;
  publishedNextWeek:number;
  failed:number;
  cancelled:number;
  draft:number;
  undated:number;
  stale:number;
  lastObservedAt:string;
}>;
export type ObservedWeeklyOrganicCap=Readonly<{
  /** Three posts total across all networks, not three per provider. */
  weeklyLimit:3;
  currentWeek:string;
  nextWeek:string;
  observedCurrentWeek:number;
  observedNextWeek:number;
  arithmeticRemainingCurrentWeek:number;
  arithmeticRemainingNextWeek:number;
  currentWeekObservedAtCap:boolean;
  nextWeekObservedAtCap:boolean;
  allSampleRowsFresh:boolean;
  incompleteEvidence:boolean;
  completeProviderInventory:false;
  schedulingAuthorized:false;
  publishingAuthorized:false;
}>;
export type ConnectorScheduleSummary=Readonly<{
  observedWeeklyOrganicCap:ObservedWeeklyOrganicCap;
  networks:readonly NetworkSummary[];
  checkedRows:number;
  supersededRows:number;
  invalidRows:number;
  observationLimitReached:boolean;
  hasFreshMetricoolObservation:boolean;
  completeCoverage:false;
  authorizesScheduling:false;
  authorizesPublishing:false;
  source:"chatgpt_connector_attested";
}>;
const object=(v:unknown):Row|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:null;
const string=(v:unknown):string|null=>
  typeof v==="string"&&v.trim().length>0?v:null;
const date=(v:unknown):number|null=>{
  const n=typeof v==="string"?Date.parse(v):NaN;
  return Number.isFinite(n)?n:null;
};
const providers=["buffer","metricool"] as const;
const channels=["linkedin","facebook","instagram","tiktok"] as const;
const isProvider=(v:unknown):v is typeof providers[number]=>providers.some(p=>p===v);
const isChannel=(v:unknown):v is typeof channels[number]=>channels.some(c=>c===v);
const scheduled=new Set(["PENDING","SCHEDULED","SENDING"]);
const published=new Set(["PUBLISHED","SENT"]);
const error=new Set(["FAILED","ERROR"]);
const cancelled=new Set(["CANCELLED"]);
const draft=new Set(["DRAFT","NEEDS_APPROVAL"]);
const validStatuses=new Set([...scheduled,...published,...error,...cancelled,...draft]);
type Parsed=Readonly<{
  provider:typeof providers[number];channel:typeof channels[number];
  accountIdentity:string;externalId:string;status:string;
  observedAt:string;observedMs:number;dueAt:string|null;
}>;
/**
 * Status timestamps are report times, not proof of network publication.
 * Missing due_at cannot be assigned to a week and is counted separately.
 */
export function summarizeConnectorSchedule(
  rawObservations:unknown, observedAt:string
):ConnectorScheduleSummary{
  const now=date(observedAt);
  if(!Array.isArray(rawObservations)||rawObservations.length>100||now===null)
    throw Error("INVALID_CONNECTOR_SCHEDULE_INPUT");
  const currentWeek=mexicoWeekStart(new Date(now));
  const nextWeek=mexicoWeekStart(new Date(now+7*86400_000));
  const latest=new Map<string,Parsed>();
  let invalidRows=0,supersededRows=0;
  for(const raw of rawObservations){
    const row=object(raw);
    const provider=row?.provider,channel=row?.channel;
    const identity=string(row?.account_identity),externalId=string(row?.external_post_id);
    const observed=string(row?.observed_at),observedMs=date(observed);
    const status=string(row?.remote_label)?.toUpperCase();
    const dueRaw=row?.due_at;
    const due=dueRaw===null||dueRaw===undefined?null:string(dueRaw);
    if(!row||!isProvider(provider)||!isChannel(channel)||!identity||
      !identity.startsWith(channel+":")||!externalId||!observed||
      observedMs===null||observedMs>now+60_000||
      !status||!validStatuses.has(status)||
      (due!==null&&date(due)===null)){
      invalidRows++;continue;
    }
    const key=JSON.stringify([provider,identity,externalId]);
    const existing=latest.get(key);
    if(existing){
      supersededRows++;
      // On an exact tie, prefer the more conservative active state.
      const oldCancelled=cancelled.has(existing.status);
      const newCancelled=cancelled.has(status);
      if(observedMs<existing.observedMs ||
         (observedMs===existing.observedMs&&newCancelled&&!oldCancelled))
        continue;
    }
    latest.set(key,{provider,channel,accountIdentity:identity,externalId,
      status,observedAt:observed,observedMs,dueAt:due});
  }
  const groups=new Map<string,{
    provider:Parsed["provider"];channel:Parsed["channel"];accountIdentity:string;
    scheduledCurrentWeek:number;scheduledNextWeek:number;
    publishedCurrentWeek:number;publishedNextWeek:number;
    failed:number;cancelled:number;draft:number;undated:number;stale:number;
    lastObservedAt:string;lastObservedMs:number;
  }>();
  let hasFreshMetricoolObservation=false;
  for(const p of latest.values()){
    const key=JSON.stringify([p.provider,p.channel,p.accountIdentity]);
    let g=groups.get(key);
    if(!g){
      g={provider:p.provider,channel:p.channel,accountIdentity:p.accountIdentity,
        scheduledCurrentWeek:0,scheduledNextWeek:0,
        publishedCurrentWeek:0,publishedNextWeek:0,
        failed:0,cancelled:0,draft:0,undated:0,stale:0,
        lastObservedAt:p.observedAt,lastObservedMs:p.observedMs};
      groups.set(key,g);
    }
    if(p.observedMs>g.lastObservedMs){
      g.lastObservedAt=p.observedAt;g.lastObservedMs=p.observedMs;
    }
    const freshness=now-p.observedMs<=15*60_000&&p.observedMs<=now;
    if(!freshness)g.stale++;
    if(p.provider==="metricool"&&freshness)hasFreshMetricoolObservation=true;
    if(cancelled.has(p.status)){g.cancelled++;continue;}
    if(draft.has(p.status)){g.draft++;continue;}
    if(error.has(p.status)){g.failed++;continue;}
    if(p.dueAt===null){g.undated++;continue;}
    const week=mexicoWeekStart(new Date(p.dueAt));
    if(scheduled.has(p.status)){
      if(week===currentWeek)g.scheduledCurrentWeek++;
      if(week===nextWeek)g.scheduledNextWeek++;
    }else if(published.has(p.status)){
      if(week===currentWeek)g.publishedCurrentWeek++;
      if(week===nextWeek)g.publishedNextWeek++;
    }
  }
  const networks=[...groups.values()].sort((a,b)=>
    a.provider.localeCompare(b.provider)||a.channel.localeCompare(b.channel)||
    a.accountIdentity.localeCompare(b.accountIdentity)
  ).map(({lastObservedMs,...summary})=>summary);
  // Observations represent separate posts per provider/account/post ID.
  // Sum scheduled + sent/published over ALL networks for the 3-piece organic
  // weekly cap; never interpret a reduced count as an available slot.
  const observedCurrentWeek=networks.reduce((sum,n)=>
    sum+n.scheduledCurrentWeek+n.publishedCurrentWeek,0);
  const observedNextWeek=networks.reduce((sum,n)=>
    sum+n.scheduledNextWeek+n.publishedNextWeek,0);
  const allSampleRowsFresh=networks.length>0&&
    networks.some(n=>n.provider==="buffer")&&
    networks.some(n=>n.provider==="metricool")&&
    networks.every(n=>n.stale===0);
  const incompleteEvidence=!allSampleRowsFresh||invalidRows>0||
    rawObservations.length>=100||
    networks.some(n=>n.undated>0);
  const observedWeeklyOrganicCap:ObservedWeeklyOrganicCap={
    weeklyLimit:3,currentWeek,nextWeek,
    observedCurrentWeek,observedNextWeek,
    arithmeticRemainingCurrentWeek:Math.max(0,3-observedCurrentWeek),
    arithmeticRemainingNextWeek:Math.max(0,3-observedNextWeek),
    currentWeekObservedAtCap:observedCurrentWeek>=3,
    nextWeekObservedAtCap:observedNextWeek>=3,
    allSampleRowsFresh,incompleteEvidence,
    completeProviderInventory:false,
    schedulingAuthorized:false,publishingAuthorized:false
  };
  return {networks,observedWeeklyOrganicCap,checkedRows:latest.size,supersededRows,invalidRows,
    observationLimitReached:rawObservations.length>=100,
    hasFreshMetricoolObservation,completeCoverage:false,
    authorizesScheduling:false,authorizesPublishing:false,
    source:"chatgpt_connector_attested"};
}
