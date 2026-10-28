import { NextResponse } from "next/server";
import { verifiedAndroidRelease } from "../../../../lib/verified-mobile-release";
export const dynamic = "force-dynamic";
export async function GET() {
  const apk = await verifiedAndroidRelease();
  if (!apk) return new Response("Descarga no disponible", {status: 404, headers: {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}});
  const response = NextResponse.redirect(apk.url, 307);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

