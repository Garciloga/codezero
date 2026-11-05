/**
 * A full-status, bounded read-only inventory of one Buffer channel.
 * A COMPLETE Buffer inventory is not proof of a complete Metricool inventory.
 * Invalid rows and unexpected account identities always fail closed.
 */
import {validateBufferReadConfig} from "./buffer-readonly.ts";

type Config={organizationId:string;channelId:string;apiKey:string};
export type BufferInventoryStatus="draft"|"needs_approval"|"scheduled"|"sending"|"sent"|"error";
export type BufferInventoryPost=Readonly<{
  id:string;status:BufferInventoryStatus;text:string;
  dueAt:string|null;sentAt:string|null;channelId:string;
}>;
export type BufferInventory=Readonly<{
  provider:"buffer";
  channelId:string;
  readOnly:true;
  observedAt:string;
  pageCount:number;
  complete:boolean;
  posts:readonly BufferInventoryPost[];
  crossProviderCoverageComplete:false;
}>;
const asObject=(v:unknown):Record<string,unknown>|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)
    ? v as Record<string,unknown>:null;
const statuses=new Set<BufferInventoryStatus>(
  ["draft","needs_approval","scheduled","sending","sent","error"]);
const cursorPattern=/^[A-Za-z0-9+/_=-]{1,1024}$/;
const iso=(v:unknown):string|null=>
  typeof v==="string"&&Number.isFinite(Date.parse(v))?v:null;

export async function readBufferFullInventory(
  config:Config,now=new Date().toISOString(),fetcher:typeof fetch=fetch
):Promise<BufferInventory>{
  validateBufferReadConfig(config);
  if(!Number.isFinite(Date.parse(now)))throw Error("BUFFER_INVENTORY_TIME_INVALID");
  const found=new Set<string>(),cursors=new Set<string>();
  const posts:BufferInventoryPost[]=[];
  let cursor:string|null=null,pageCount=0,complete=false;
  for(let i=0;i<5;i++){
    const query=\`query NaraFullBufferRead {
      posts(first:50,after:\${cursor===null?"null":JSON.stringify(cursor)},
        input:{organizationId:\${JSON.stringify(config.organizationId)},
          filter:{channelIds:[\${JSON.stringify(config.channelId)}],
            status:[draft,needs_approval,scheduled,sending,sent,error]}}){
        edges{node{id text channelId status dueAt sentAt}}
        pageInfo{hasNextPage endCursor}
      }
    }\`;
    const r=await fetcher("https://api.buffer.com",{
      method:"POST",headers:{
        "Authorization":"Bearer "+config.apiKey,
        "Content-Type":"application/json","Accept":"application/json"
      },body:JSON.stringify({query}),cache:"no-store",
      signal:AbortSignal.timeout(8000)
    });
    if(!r.ok)throw Error("BUFFER_INVENTORY_UNAVAILABLE");
    const length=Number(r.headers.get("content-length")||"0");
    if(Number.isFinite(length)&&length>1_000_000)throw Error("BUFFER_INVENTORY_TOO_LARGE");
    let data:unknown;
    try{data=await r.json();}catch{throw Error("BUFFER_INVENTORY_INVALID");}
    const root=asObject(data),postsData=asObject(asObject(root?.data)?.posts);
    const info=asObject(postsData?.pageInfo);
    if(!root||Array.isArray(root.errors)&&root.errors.length>0||
       !postsData||!Array.isArray(postsData.edges)||postsData.edges.length>50||
       !info||typeof info.hasNextPage!=="boolean")
      throw Error("BUFFER_INVENTORY_INVALID");
    for(const edge of postsData.edges){
      const p=asObject(asObject(edge)?.node);
      if(!p||typeof p.id!=="string"||!p.id.trim()||found.has(p.id)||
        typeof p.text!=="string"||p.channelId!==config.channelId||
        !statuses.has(p.status as BufferInventoryStatus))
        throw Error("BUFFER_INVENTORY_ACCOUNT_OR_DATA_MISMATCH");
      found.add(p.id);
      posts.push({
        id:p.id,text:p.text.slice(0,6000),
        channelId:config.channelId,status:p.status as BufferInventoryStatus,
        dueAt:iso(p.dueAt),sentAt:iso(p.sentAt)
      });
    }
    pageCount++;
    if(!info.hasNextPage){complete=true;break;}
    const next=info.endCursor;
    if(typeof next!=="string"||!cursorPattern.test(next)||cursors.has(next))
      throw Error("BUFFER_INVENTORY_PAGINATION_UNSAFE");
    cursor=next;cursors.add(next);
  }
  return {provider:"buffer",channelId:config.channelId,
    readOnly:true,observedAt:now,pageCount,complete,posts,
    crossProviderCoverageComplete:false};
}
