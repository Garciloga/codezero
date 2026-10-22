import {discoveryQuery,normalizeDiscovery,type DiscoveryQuery} from './opportunity-discovery';

/** Fixed provider origin prevents SSRF. Shared daily Next fetch cache avoids polling per user. */
export async function discoverVacancies(input:DiscoveryQuery){
  const q=discoveryQuery(input);const url=new URL('https://himalayas.app/jobs/api/search');
  url.searchParams.set('q',q.query);if(q.country)url.searchParams.set('country',q.country);
  url.searchParams.set('page',String(q.page));url.searchParams.set('sort','recent');
  const response=await fetch(url,{next:{revalidate:86400},signal:AbortSignal.timeout(12000),redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok)throw Error(response.status===429?'PROVIDER_BUSY':'PROVIDER_UNAVAILABLE');
  if(Number(response.headers.get('content-length'))>2_000_000)throw Error('INVALID_PROVIDER');
  // Bound streamed bytes too: content-length can be absent or incorrect.
  const reader=response.body?.getReader();if(!reader)throw Error('INVALID_PROVIDER');
  const decoder=new TextDecoder();let text='',bytes=0;
  try{while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>2_000_000)throw Error('INVALID_PROVIDER');text+=decoder.decode(chunk.value,{stream:true});}text+=decoder.decode();}
  finally{await reader.cancel().catch(()=>{});}
  return {...normalizeDiscovery(JSON.parse(text)),query:q};
}
