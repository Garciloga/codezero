import type { InventoryRpc } from "./workspace.mjs";

export type PendingMovement = {
  id: string;
  created: number;
  label: string;
  kind: "stock" | "count_submit";
  fields: Record<string, string | number>;
};
type Envelope = {
  id: string;
  scope: string;
  iv: Uint8Array<ArrayBuffer>;
  cipher: ArrayBuffer;
  created: number;
};
const encoder = new TextEncoder();
function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function open() {
  const r = indexedDB.open("inventory360", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("keys");
    r.result
      .createObjectStore("queue", { keyPath: "id" })
      .createIndex("scope", "scope");
  };
  return request(r);
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export async function inventoryQueue(
  actor: string,
  org: string,
  scope: string,
  location: string,
) {
  const db = await open(),
    partition = [actor, org, scope, location].join("/");
  const fresh = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const tx = db.transaction("keys", "readwrite"),
    keys = tx.objectStore("keys"),
    ready = done(tx);
  const existing: CryptoKey | undefined = await request(keys.get(partition));
  if (!existing) keys.add(fresh, partition);
  await ready;
  const key = existing ?? fresh;
  const params = (id: string, iv: Uint8Array<ArrayBuffer>) => ({
    name: "AES-GCM",
    iv,
    additionalData: encoder.encode(partition + "/" + id),
  });
  async function remove(id: string) {
    const tx = db.transaction("queue", "readwrite");
    tx.objectStore("queue").delete(id);
    await done(tx);
  }
  async function list() {
    const entries: Envelope[] = await request(
      db
        .transaction("queue")
        .objectStore("queue")
        .index("scope")
        .getAll(partition),
    );
    return Promise.all(
      entries
        .sort((a, b) => a.created - b.created)
        .map(async (e) => {
          const contents = await crypto.subtle.decrypt(
            params(e.id, e.iv),
            key,
            e.cipher,
          );
          return JSON.parse(
            new TextDecoder().decode(contents),
          ) as PendingMovement;
        }),
    );
  }
  return {
    list,
    remove,
    close: () => db.close(),
    async add(item: PendingMovement) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = await crypto.subtle.encrypt(
        params(item.id, iv),
        key,
        encoder.encode(JSON.stringify(item)),
      );
      const tx = db.transaction("queue", "readwrite");
      tx.objectStore("queue").add({
        id: item.id,
        scope: partition,
        created: item.created,
        iv,
        cipher,
      });
      await done(tx);
    },
    async sync(rpc: InventoryRpc) {
      for (const item of await list()) {
        const { data, error } = await rpc("inventory_sync", {
          p_actor: actor,
          p_org: org,
          p_request: item.id,
          p_kind: item.kind,
          p_fields: item.fields,
        });
        if (
          error ||
          !data ||
          typeof data !== "object" ||
          !("ok" in data) ||
          data.ok !== true
        )
          return error?.code || "pending";
        await remove(item.id);
      }
      return "";
    },
  };
}
