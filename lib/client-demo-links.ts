import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "garciloga-demo-client-v1:";

/** A short-lived customer journey is public only when both the signed id and database state agree. */
export function signClientDemoLink(id: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("DEMO_SIGNING_UNAVAILABLE");
  return createHmac("sha256", secret).update(PREFIX + id).digest("base64url");
}

export function validateClientDemoLink(id: string, signature: string): boolean {
  if (!/^[a-f0-9-]{36}$/i.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return false;
  const expected = signClientDemoLink(id);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function clientDemoHref(id: string, signature = signClientDemoLink(id)) {
  return "/demo/cliente/" + encodeURIComponent(id) + "/" + encodeURIComponent(signature);
}

export const DEMO_EXPIRY_HOURS = [1, 24, 72, 168, 336] as const;
