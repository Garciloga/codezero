export function isTrustedBrowserRequest(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(req.url).origin);
  } catch {}

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {}
  }

  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto") ?? "https";
  if (forwardedHost) {
    allowed.add(`${forwardedProto}://${forwardedHost}`);
  }

  return allowed.has(origin);
}

/**
 * High-risk financial POSTs must not trust client-supplied forwarded-host/proto
 * as authority for the Origin check. Vercel's request URL or a configured
 * canonical app URL is the only source of a valid origin.
 */
export function isTrustedFinanceBrowserRequest(req:Request):boolean {
 const origin=req.headers.get('origin');
 if(!origin)return false;
 try {
  const parsed=new URL(origin);
  if(parsed.origin!==origin||!['https:','http:'].includes(parsed.protocol))return false;
  const allowed=new Set<string>([new URL(req.url).origin]);
  if(process.env.NEXT_PUBLIC_APP_URL){
   const configured=new URL(process.env.NEXT_PUBLIC_APP_URL);
   if(['https:','http:'].includes(configured.protocol))allowed.add(configured.origin);
  }
  return allowed.has(origin);
 }catch{return false;}
}
