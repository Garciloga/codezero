import {inferEditorialTopic} from "./editorial-intelligence.ts";
import type {EditorialHistory,EditorialSignal} from "./editorial-intelligence";

const channels=new Set(["linkedin","facebook","instagram","tiktok"]);
const providers=new Set(["buffer","metricool"]);
const topics=new Set(["decisions","teams","growth","talent"]);
const record=(v:unknown):Record<string,unknown>|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;

/** Conservatively translate trusted SQL readbacks into editorial context. */
export function extractEditorialEvidence(jobs:unknown,metrics:unknown):{
  history:EditorialHistory[];signals:EditorialSignal[]
}{
  const history:EditorialHistory[]=[];
  for(const item of Array.isArray(jobs)?jobs:[]){
    const p=record(item);
    const topic=typeof p?.preview_text==="string"
      ?inferEditorialTopic(p.preview_text):null;
    if(!topic||!channels.has(String(p?.channel))||
       typeof p?.due_at!=="string"||!Number.isFinite(Date.parse(p.due_at)))
      continue;
    history.push({
      channel:p.channel as EditorialHistory["channel"],
      topic,date:p.due_at
    });
  }
  history.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  const signals:EditorialSignal[]=[];
  for(const item of Array.isArray(metrics)?metrics:[]){
    const p=record(item);
    if(!p)continue;
    const provider=String(p.provider),channel=String(p.channel);
    const topic=String(p.topic);
    const impressions=Number(p.impressions),interactions=Number(p.interactions);
    if(!providers.has(provider)||!channels.has(channel)||!topics.has(topic)||
       typeof p.observed_at!=="string"||!Number.isFinite(Date.parse(p.observed_at))||
       !Number.isSafeInteger(impressions)||!Number.isSafeInteger(interactions)||
       impressions<0||interactions<0||interactions>impressions)
      continue;
    signals.push({
      source:provider as EditorialSignal["source"],
      channel:channel as EditorialSignal["channel"],
      topic:topic as EditorialSignal["topic"],
      impressions,interactions,observedAt:p.observed_at
    });
  }
  return{history,signals};
}
