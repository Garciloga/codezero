/**
 * Real, read-only performance snapshots from the official Buffer GraphQL API.
 * Works with a personal API key. No scheduling, writing or publishing.
 * Missing metrics are NULL, never a fabricated zero.
 */
import type { Target } from "./publication-authoring";
import { composeEditorialText } from "./editorial-intelligence.ts";
import type { EditorialTopic, EditorialSignal } from "./editorial-intelligence";
import { validateBufferReadConfig } from "./buffer-readonly.ts";

type BufferConfig = {
  organizationId:string;
  channelId:string;
  apiKey:string;
};
export type BufferPerformancePost = {
  externalPostId:string;
  channelId:string;
  topic:EditorialTopic|null;
  impressions:number|null;
  interactions:number|null;
  metricsUpdatedAt:string|null;
  hasUsableRankingSignal:boolean;
};
export type BufferPerformanceSnapshot = {
  provider:"buffer";
  readOnly:true;
  observedAt:string;
  posts:BufferPerformancePost[];
  pages:number;
  truncated:boolean;
  crossProviderCoverageComplete:false;
};

type Fetcher = typeof fetch;
type Dict = Record<string,unknown>;
const obj = (input:unknown):Dict|null=>
  input && typeof input==="object" && !Array.isArray(input) ? input as Dict : null;
const allowedMetrics = new Set(["impressions","reactions","comments","shares","reposts"]);
const cursorFormat=/^[a-zA-Z0-9+/_=-]{1,1024}$/;
const topics:readonly EditorialTopic[]=["decisions","teams","growth","talent"];
const locales=["es","en"] as const;

function exactTopic(text:string,channel:Target["channel"]):EditorialTopic|null{
  const cleaned=text.normalize("NFC").replace(/\r\n?/g,"\n").trim();
  for(const topic of topics)for(const locale of locales)
    if(cleaned===composeEditorialText(topic,locale,channel))return topic;
  return null;
}
function validDate(s:unknown):string|null{
  return typeof s==="string" && Number.isFinite(Date.parse(s))?s:null;
}
function safeMetricValue(x:unknown):number|null{
  return typeof x==="number" && Number.isSafeInteger(x) && x>=0 && x<=1_000_000_000
    ? x : null;
}
export function parseBufferPerformancePost(
  raw:unknown,channelId:string,channel:Target["channel"],at:string
):BufferPerformancePost{
  const p=obj(raw);
  const when=Date.parse(at);
  if(!p || typeof p.id!=="string" || !p.id.trim() || p.channelId!==channelId ||
      typeof p.text!=="string" || !Number.isFinite(when))
    throw Error("BUFFER_PERFORMANCE_UNTRUSTED");
  if(!Array.isArray(p.metrics)||p.metrics.length>50)throw Error("BUFFER_METRICS_MALFORMED");
  const metrics=new Map<string,number>();
  for(const entry of p.metrics){
    const m=obj(entry);
    if(!m || typeof m.type!=="string")throw Error("BUFFER_METRICS_MALFORMED");
    if(!allowedMetrics.has(m.type))continue;
    const value=safeMetricValue(m.value);
    if(value===null||metrics.has(m.type))throw Error("BUFFER_METRICS_MALFORMED");
    metrics.set(m.type,value);
  }
  const impressions=metrics.get("impressions")??null;
  const interactions=["reactions","comments","shares","reposts"].reduce(
    (n,key)=>n+(metrics.get(key)??0),0);
  const hasSomeInteractionMetric=["reactions","comments","shares","reposts"]
    .some(key=>metrics.has(key));
  const metricsUpdatedAt=validDate(p.metricsUpdatedAt);
  const fresh=metricsUpdatedAt!==null&&Date.parse(metricsUpdatedAt)<=when&&
    when-Date.parse(metricsUpdatedAt)<=30*24*60*60_000;
  const topic=exactTopic(p.text,channel);
  return{
    externalPostId:p.id,channelId,topic,impressions,
    interactions:hasSomeInteractionMetric?interactions:null,
    metricsUpdatedAt,
    hasUsableRankingSignal:Boolean(topic&&fresh&&impressions!==null&&
      impressions>=100&&hasSomeInteractionMetric&&interactions<=impressions)
  };
}
function graphQLPage(config:BufferConfig,after:string|null):string{
  if(after!==null&&!cursorFormat.test(after))throw Error("BUFFER_PERFORMANCE_CURSOR_INVALID");
  return 'query NaraPerformance { posts(first: 50, after: '+
    (after===null?"null":JSON.stringify(after))+
    ', input: { organizationId: "'+config.organizationId+
    '", filter: { status: [sent], channelIds: ["'+config.channelId+
    '"] } }) { edges { node { id text channelId metrics { type name value unit } metricsUpdatedAt } } '+
    'pageInfo { hasNextPage endCursor } } }';
}
export async function readBufferPerformance(
  config:BufferConfig,
  observedAt=new Date().toISOString(),
  fetcher:Fetcher=fetch
):Promise<BufferPerformanceSnapshot>{
  validateBufferReadConfig(config);
  if(!Number.isFinite(Date.parse(observedAt)))throw Error("BUFFER_PERFORMANCE_DATE_INVALID");
  const posts:BufferPerformancePost[]=[];
  const seenIds=new Set<string>(),seenCursors=new Set<string>();
  let cursor:string|null=null, pages=0, truncated=true;
  for(let i=0;i<2;i++){
    const res=await fetcher("https://api.buffer.com",{
      method:"POST",
      headers:{"Authorization":"Bearer "+config.apiKey,
        "Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({query:graphQLPage(config,cursor)}),
      cache:"no-store",signal:AbortSignal.timeout(8000)
    });
    if(!res.ok)throw Error("BUFFER_PERFORMANCE_READ_FAILED");
    const len=Number(res.headers.get("content-length")||"0");
    if(Number.isFinite(len)&&len>1_000_000)throw Error("BUFFER_PERFORMANCE_TOO_LARGE");
    let raw:unknown;
    try{raw=await res.json();}catch{throw Error("BUFFER_PERFORMANCE_INVALID_JSON");}
    const outer=obj(raw),collection=obj(obj(outer?.data)?.posts);
    const info=obj(collection?.pageInfo);
    if(!outer||Array.isArray(outer.errors)&&outer.errors.length>0 ||
      !collection||!Array.isArray(collection.edges)||collection.edges.length>50||
      !info||typeof info.hasNextPage!=="boolean")
      throw Error("BUFFER_PERFORMANCE_INVALID_RESPONSE");
    for(const edge of collection.edges){
      const row=parseBufferPerformancePost(obj(edge)?.node,
        config.channelId,"linkedin",observedAt);
      if(seenIds.has(row.externalPostId))throw Error("BUFFER_PERFORMANCE_DUPLICATE");
      seenIds.add(row.externalPostId); posts.push(row);
    }
    pages++;
    if(!info.hasNextPage){truncated=false;break;}
    if(typeof info.endCursor!=="string" ||
      !cursorFormat.test(info.endCursor)||seenCursors.has(info.endCursor))
      throw Error("BUFFER_PERFORMANCE_UNSAFE_PAGINATION");
    cursor=info.endCursor;
    seenCursors.add(cursor);
  }
  return{provider:"buffer",readOnly:true,observedAt,posts,pages,truncated,
    crossProviderCoverageComplete:false};
}
export function signalsFromBufferPerformance(
  snapshot:BufferPerformanceSnapshot, target:Target
):EditorialSignal[]{
  if(target.provider!=="buffer"||target.channel!=="linkedin" ||
    snapshot.provider!=="buffer" || !snapshot.readOnly ||
    snapshot.posts.some(p=>p.channelId!==target.accountId))
    return[];
  return snapshot.posts.filter(p=>p.hasUsableRankingSignal&&p.topic!==null &&
    p.impressions!==null&&p.interactions!==null&&p.metricsUpdatedAt!==null)
    .map(p=>({
      source:"buffer" as const,
      channel:"linkedin" as const,
      topic:p.topic!,
      impressions:p.impressions!,
      interactions:p.interactions!,
      observedAt:p.metricsUpdatedAt!
    }));
}
