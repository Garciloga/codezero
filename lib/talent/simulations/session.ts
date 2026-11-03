import { createHmac, timingSafeEqual } from "node:crypto";
import type { Simulation } from "./adapter.ts";
export type Session = {
  organizationId: string;
  applicationId: string;
  userId: string;
  expires: number;
  simulation: Simulation;
};
function key(secret: string) {
  if (secret.length < 32) throw new Error("SIMULATION_SIGNING_NOT_CONFIGURED");
  return secret;
}
export function seal(session: Session, secret: string) {
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return (
    body +
    "." +
    createHmac("sha256", key(secret)).update(body).digest("base64url")
  );
}
export function unseal(
  token: string,
  secret: string,
  scope: { organizationId: string; applicationId: string; userId: string },
  now = Date.now(),
): Session {
  if (typeof token !== "string" || token.length > 24000)
    throw new Error("INVALID_SESSION");
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("INVALID_SESSION");
  const expected = createHmac("sha256", key(secret)).update(parts[0]).digest();
  const actual = Buffer.from(parts[1], "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    throw new Error("INVALID_SESSION");
  const session = JSON.parse(
    Buffer.from(parts[0], "base64url").toString("utf8"),
  ) as Session;
  if (
    session.organizationId !== scope.organizationId ||
    session.applicationId !== scope.applicationId ||
    session.userId !== scope.userId ||
    !Number.isFinite(session.expires) ||
    session.expires <= now
  )
    throw new Error("INVALID_SESSION");
  return session;
}
