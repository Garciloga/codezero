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

  // x-forwarded-host/proto arrive with the request and may be client-controlled,
  // so they are never reflected into the allowlist (issue #136).

  return allowed.has(origin);
}
