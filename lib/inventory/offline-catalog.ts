import type { WorkspaceSnapshot } from "./workspace.mjs";
import type { FlowRow } from "./flow-transport.mjs";
export type CaptureCatalog = {
  actor: string;
  org: string;
  scope: WorkspaceSnapshot["scope"]["scope"];
  location: string;
  name: string;
  products: WorkspaceSnapshot["products"];
  counts: FlowRow[];
};
const slot = "inventory360.provisional.v1";
const encoder = new TextEncoder();
async function derive(secret: string, salt: Uint8Array<ArrayBuffer>) {
  if (secret.length < 12) throw Error();
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export function forgetCatalog() {
  localStorage.removeItem(slot);
}
export function hasCatalog() {
  return !!localStorage.getItem(slot);
}
export async function protectCatalog(catalog: CaptureCatalog, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(secret, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(catalog)),
  );
  const bytes = new Uint8Array(cipher);
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  localStorage.setItem(
    slot,
    JSON.stringify({ salt: [...salt], iv: [...iv], cipher: btoa(text) }),
  );
}
export async function unlockCatalog(secret: string): Promise<CaptureCatalog> {
  const { salt, iv, cipher } = JSON.parse(localStorage.getItem(slot) ?? "null");
  const key = await derive(secret, new Uint8Array(salt));
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(iv) },
    key,
    Uint8Array.from(atob(cipher), (c) => c.charCodeAt(0)),
  );
  return JSON.parse(new TextDecoder().decode(raw));
}
