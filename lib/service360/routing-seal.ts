import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

export function deriveRoutingKey(key: string, purpose: string) {
  return createHmac("sha256", Buffer.from(key, "hex")).update(purpose).digest();
}

export function sealRouting(value: string, key: string, purpose: string, scope: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveRoutingKey(key, purpose), nonce);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([nonce, cipher.update(value, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function unsealRouting(encoded: string, key: string, purpose: string, scope: string) {
  const payload = Buffer.from(encoded, "base64url");
  if (payload.length <= 28) throw new Error("SERVICE360_ROUTING_PAYLOAD");
  const decipher = createDecipheriv("aes-256-gcm", deriveRoutingKey(key, purpose), payload.subarray(0, 12));
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(payload.subarray(-16));
  return Buffer.concat([decipher.update(payload.subarray(12, -16)), decipher.final()]).toString("utf8");
}
