import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import sharp from "sharp";
import {GET} from "../app/api/marketing/media/mapa-de-decisiones-tiktok.jpg/route.ts";

const source="https://garciloga.com/api/marketing/media/mapa-de-decisiones-tiktok.png";
const imageHeaders={"Content-Type":"image/png"};

async function withMockFetch(handler,run){
 const previous=globalThis.fetch;
 globalThis.fetch=handler;
 try{return await run();}finally{globalThis.fetch=previous;}
}
const fixture=()=>sharp({create:{
 width:9,height:13,channels:4,background:{r:45,g:150,b:86,alpha:0.95}
}}).png().toBuffer();

test("TikTok image route converts real PNG to JPEG, with truthful MIME and unchanged dimensions",async()=>{
 const png=await fixture();
 let calls=0;
 await withMockFetch(async (url,options)=>{
  calls++;
  assert.equal(url,source);
  assert.equal(options.next.revalidate,3600);
  return new Response(new Uint8Array(png),{status:200,headers:imageHeaders});
 },async()=>{
  const response=await GET();
  assert.equal(response.status,200);
  assert.equal(response.headers.get("content-type"),"image/jpeg");
  assert.equal(response.headers.get("x-content-type-options"),"nosniff");
  assert.match(response.headers.get("cache-control"),/public/);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(bytes[0],0xff);
  assert.equal(bytes[1],0xd8);
  const data=await sharp(bytes).metadata();
  assert.equal(data.format,"jpeg");
  assert.equal(data.width,9);
  assert.equal(data.height,13);
 });
 assert.equal(calls,1);
});

test("TikTok route refuses upstream HTML/error instead of presenting mislabeled PNG",async()=>{
 for(const [status,type] of [[500,"image/png"],[200,"text/html"],[200,"image/jpeg"]]){
  await withMockFetch(async()=>new Response("invalid",{status,headers:{"Content-Type":type}}),async()=>{
   const r=await GET();
   assert.equal(r.status,502);
   assert.equal(r.headers.get("content-type"),"application/json");
   assert.match(await r.text(),/MEDIA_UNAVAILABLE/);
  });
 }
});

test("TikTok route rejects oversized or malformed content before returning image",async()=>{
 const png=await fixture();
 for(const mock of [
  new Response(new Uint8Array(png),{headers:{...imageHeaders,"Content-Length":"5000001"}}),
  new Response(new Uint8Array([0,1,2,3,4,5,6,7]),{headers:imageHeaders}),
  new Response(new Uint8Array([]),{headers:imageHeaders})
 ]){
  await withMockFetch(async()=>mock,async()=>{
   const r=await GET();assert.equal(r.status,502);
   assert.equal(r.headers.get("cache-control"),"private, no-store");
  });
 }
});

test("TikTok route fails closed on unavailable origin, and has no social side effects",async()=>{
 await withMockFetch(async()=>{throw Error("timeout");},async()=>{
  const r=await GET();
  assert.equal(r.status,502);
 });
 const code=readFileSync(new URL(
  "../app/api/marketing/media/mapa-de-decisiones-tiktok.jpg/route.ts",import.meta.url),"utf8");
 assert.match(code,/const trustedPngUrl="https:\/\/garciloga\.com\/api\/marketing\/media\/mapa-de-decisiones-tiktok\.png"/);
 assert.match(code,/sharp\(input,\{limitInputPixels:12_000_000\}\)/);
 assert.doesNotMatch(code,/export\s+(?:async\s+)?function\s+(?:POST|PUT|DELETE|PATCH)/);
 assert.doesNotMatch(code,/api\.metricool|api\.buffer|createPost|sendPost|process\.env/);
});
