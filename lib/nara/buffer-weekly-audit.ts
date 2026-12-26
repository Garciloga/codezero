/**
 * Read-only Buffer account-week inventory. Counts only the single, configured
 * Buffer channel. It cannot establish cross-provider coverage or permissions.
 */
import {mexicoWeekStart} from "./weekly-calendar.ts";
import type {BufferInventory,BufferInventoryPost} from "./buffer-full-inventory.ts";

export type BufferWeekAudit=Readonly<{
  weekStart:string;
  scheduled:number;
  sending:number;
  sent:number;
  queuedOrSent:number;
  undatedActivePosts:number;
  errorPosts:number;
  fullChannelInventory:boolean;
  maxRemainingWeeklySlotsUpperBound:number|null;
  crossProviderCoverageComplete:false;
  publishingAuthorized:false;
}>;

const validTimestamp=(stamp:string|null):Date|null=>{
  if(stamp===null)return null;
  const date=new Date(stamp);
  return Number.isFinite(date.getTime())?date:null;
};

/** Future scheduled posts use dueAt; sent posts use sentAt, falling back to dueAt. */
function postWeek(post:BufferInventoryPost):string|null{
  const instant=post.status==="sent"
    ?validTimestamp(post.sentAt)??validTimestamp(post.dueAt)
    :validTimestamp(post.dueAt);
  return instant===null?null:mexicoWeekStart(instant);
}

/**
 * A missing date, partial pagination or stale snapshot removes the ability
 * to calculate even a Buffer-only upper bound. It never promotes a post.
 */
export function auditBufferWeek(
  inventory:BufferInventory,weekStart:string,observedAt:string
):BufferWeekAudit{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)||
     !Number.isFinite(Date.parse(weekStart+"T00:00:00Z"))||
     mexicoWeekStart(new Date(weekStart+"T12:00:00Z"))!==weekStart)
    throw Error("INVALID_BUFFER_WEEK");
  const now=Date.parse(observedAt),snapshotAt=Date.parse(inventory.observedAt);
  if(!Number.isFinite(now))throw Error("INVALID_BUFFER_AUDIT_TIME");
  const fresh=Number.isFinite(snapshotAt)&&snapshotAt<=now&&now-snapshotAt<=15*60_000;
  let scheduled=0,sending=0,sent=0,undatedActivePosts=0,errorPosts=0;
  const seenIds=new Set<string>();
  let unreliable=false;
  for(const post of inventory.posts){
    if(post.channelId!==inventory.channelId||seenIds.has(post.id)){
      unreliable=true;continue;
    }
    seenIds.add(post.id);
    if(post.status==="draft"||post.status==="needs_approval")continue;
    const week=postWeek(post);
    if(week===null){
      undatedActivePosts++;
      continue;
    }
    if(week!==weekStart)continue;
    if(post.status==="scheduled")scheduled++;
    else if(post.status==="sending")sending++;
    else if(post.status==="sent")sent++;
    else if(post.status==="error")errorPosts++;
  }
  const fullChannelInventory=inventory.complete&&fresh&&!unreliable&&
    undatedActivePosts===0&&errorPosts===0;
  const queuedOrSent=scheduled+sending+sent;
  return {
    weekStart,scheduled,sending,sent,queuedOrSent,undatedActivePosts,errorPosts,
    fullChannelInventory,
    maxRemainingWeeklySlotsUpperBound:fullChannelInventory
      ?Math.max(0,3-queuedOrSent):null,
    crossProviderCoverageComplete:false,
    publishingAuthorized:false
  };
}
