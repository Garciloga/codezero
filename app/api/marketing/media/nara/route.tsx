import {NextRequest,NextResponse} from "next/server";
import {renderNaraVisualAsset} from "../../../../../lib/marketing/nara-organic-assets";
import type {EditorialTopic} from "../../../../../lib/nara/editorial-intelligence";
import type {NaraVisualChannel,NaraVisualLocale,NaraVisualVariant} from "../../../../../lib/marketing/nara-organic-assets";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const topics=new Set(["decisions","teams","growth","talent"]);
const locales=new Set(["es","en"]);
const channels=new Set(["linkedin","facebook","instagram","tiktok"]);
const variants=new Set(["statement","question","path"]);

/** Public, same-origin, cacheable branded PNG; accepts ONLY predefined copy. */
export async function GET(request:NextRequest){
  const params=request.nextUrl.searchParams;
  if([...params.keys()].some(k=>!["topic","locale","channel","variant"].includes(k)) ||
    !topics.has(params.get("topic")??"") ||
    !locales.has(params.get("locale")??"") ||
    !channels.has(params.get("channel")??"") ||
    !variants.has(params.get("variant")??"statement")){
    return NextResponse.json({error:"INVALID_CREATIVE"},{status:400,headers:{"Cache-Control":"no-store"}});
  }
  return renderNaraVisualAsset({
    topic:params.get("topic") as EditorialTopic,
    locale:params.get("locale") as NaraVisualLocale,
    channel:params.get("channel") as NaraVisualChannel,
    variant:(params.get("variant")??"statement") as NaraVisualVariant
  });
}
