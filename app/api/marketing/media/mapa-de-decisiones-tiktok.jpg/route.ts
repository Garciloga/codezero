import sharp from "sharp";

export const runtime="nodejs";
export const dynamic="force-dynamic";

/**
 * Zero-cost media compatibility bridge for Garciloga's OWN public creative.
 * TikTok photo publishing via Metricool rejects image/png; return actual JPEG
 * bytes with the correct MIME, not a PNG renamed to .jpg.
 *
 * No user-controlled URLs, credentials, social API calls or mutations.
 */
const trustedPngUrl="https://garciloga.com/api/marketing/media/mapa-de-decisiones-tiktok.png";
const maxSourceBytes=5_000_000;
const pngHeader=[137,80,78,71,13,10,26,10] as const;

const unavailable=()=>new Response(JSON.stringify({error:"MEDIA_UNAVAILABLE"}),{
  status:502,headers:{"Content-Type":"application/json",
    "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}
});

export async function GET():Promise<Response>{
  try{
    const original=await fetch(trustedPngUrl,{
      next:{revalidate:3600},
      signal:AbortSignal.timeout(8000)
    });
    if(!original.ok||
       original.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="image/png")
      return unavailable();
    const advertised=original.headers.get("content-length");
    if(advertised!==null&&(!Number.isFinite(Number(advertised))||
       Number(advertised)>maxSourceBytes))return unavailable();

    const input=new Uint8Array(await original.arrayBuffer());
    if(input.byteLength<8||input.byteLength>maxSourceBytes||
       !pngHeader.every((byte,index)=>input[index]===byte))
      return unavailable();

    const output=await sharp(input,{limitInputPixels:12_000_000})
      .flatten({background:"#ffffff"}).jpeg({quality:90}).toBuffer();
    if(output.byteLength===0||output.byteLength>maxSourceBytes)
      return unavailable();

    return new Response(new Uint8Array(output),{
      status:200,headers:{
        "Content-Type":"image/jpeg",
        "Cache-Control":"public, max-age=3600",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }catch{
    return unavailable();
  }
}
