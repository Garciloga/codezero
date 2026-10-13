/**
 * Browser mutation CSRF guard. Trust only the server's request URL and the
 * app origin explicitly configured by the operator. Forwarded headers can be
 * client-controlled and must never enlarge the allowlist.
 */
export function isTrustedBrowserRequest(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;

  try {
    const parsedOrigin = new URL(origin);
    // Origin is a serialized origin, not an arbitrary URL with a path or login.
    if (!["http:", "https:"].includes(parsedOrigin.protocol)
      || parsedOrigin.origin !== origin
      || parsedOrigin.username || parsedOrigin.password
      || parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash) return false;

    if (origin === new URL(req.url).origin) return true;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (!appUrl) return false;
    const configured = new URL(appUrl);
    return ["http:", "https:"].includes(configured.protocol)
      && origin === configured.origin;
  } catch {
    return false;
  }
}
