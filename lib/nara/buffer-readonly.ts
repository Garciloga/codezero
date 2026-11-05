/**
 * Server-side, read-only Buffer GraphQL client.
 *
 * Does NOT create, schedule, modify or delete posts. No general-purpose
 * arbitrary URL, query, organization or channel can be supplied by the browser.
 * A Buffer snapshot alone never certifies absence of Metricool duplicates.
 *
 * Buffer public API: https://api.buffer.com (GraphQL)
 * Server secret: GARCILOGA_NARA_BUFFER_API_KEY (never NEXT_PUBLIC_).
 */
export type BufferReadStatus = "scheduled" | "sent" | "error";
export type BufferReadPost = {
  id: string;
  text: string;
  status: BufferReadStatus;
  dueAt: string | null;
  sentAt: string | null;
  createdAt: string | null;
};
export type BufferReadResult = {
  provider: "buffer";
  readOnly: true;
  organizationId: string;
  channelId: string;
  observedAt: string;
  posts: BufferReadPost[];
  pageCount: number;
  truncated: boolean;
  crossProviderCoverageComplete: false;
};
type BufferConfig = Readonly<{
  organizationId: string;
  channelId: string;
  apiKey: string;
}>;
type NetworkFetch = typeof fetch;
const hexId = /^[a-f0-9]{24}$/;
const allowedStatus = new Set(["scheduled","sent","error"]);
const cursorPattern = /^[a-zA-Z0-9+/_=-]{1,1024}$/;

/** Refuse malformed or untrusted account configuration before any network call. */
export function validateBufferReadConfig(config: BufferConfig): void {
  if (!hexId.test(config.organizationId) || !hexId.test(config.channelId) ||
      !config.apiKey || /[\r\n]/.test(config.apiKey) || config.apiKey.length > 2048) {
    throw new Error("BUFFER_CONFIG_INVALID");
  }
}
function queryPage(config: BufferConfig, after: string | null): string {
  if (after !== null && !cursorPattern.test(after)) throw Error("BUFFER_CURSOR_INVALID");
  // Only allowlisted 24-character hex IDs and validated cursors are interpolated.
  return `query NaraReadBufferPosts {
    posts(first: 50, after: ${after === null ? "null" : JSON.stringify(after)},
      input: {
        organizationId: "${config.organizationId}",
        filter: { channelIds: ["${config.channelId}"], status: [scheduled, sent, error] }
      }) {
      edges { node { id text status channelId dueAt sentAt createdAt } }
      pageInfo { endCursor hasNextPage }
    }
  }`;
}
function object(v: unknown): Record<string,unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? v as Record<string,unknown> : null;
}
const optionalIso = (v: unknown): string | null =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null;

/**
 * Pagination is bounded to four pages (up to 200 posts). If more exist,
 * `truncated` is true. Even an untruncated Buffer read is not complete
 * cross-provider coverage and is NEVER authorization to dispatch.
 */
export async function readBufferPosts(
  config: BufferConfig,
  fetcher: NetworkFetch = fetch,
  observedAt = new Date().toISOString()
): Promise<BufferReadResult> {
  validateBufferReadConfig(config);
  if (!Number.isFinite(Date.parse(observedAt))) throw Error("BUFFER_OBSERVATION_INVALID");
  const posts: BufferReadPost[] = [];
  const ids = new Set<string>();
  const cursors = new Set<string>();
  let after: string | null = null;
  let truncated = true;
  let pageCount = 0;
  for (let page = 0; page < 4; page++) {
    const response = await fetcher("https://api.buffer.com", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + config.apiKey,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({query: queryPage(config, after)}),
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw Error("BUFFER_READ_FAILED");
    const length = Number(response.headers.get("content-length") || "0");
    if (Number.isFinite(length) && length > 1_000_000) throw Error("BUFFER_RESPONSE_TOO_LARGE");
    let payload: unknown;
    try { payload = await response.json(); } catch { throw Error("BUFFER_RESPONSE_INVALID"); }
    const root = object(payload);
    const data = object(root?.data);
    const collection = object(data?.posts);
    const info = object(collection?.pageInfo);
    if (!root || (Array.isArray(root.errors) && root.errors.length > 0) ||
        !collection || !Array.isArray(collection.edges) ||
        collection.edges.length > 50 || !info ||
        typeof info.hasNextPage !== "boolean") throw Error("BUFFER_RESPONSE_INVALID");

    for (const rawEdge of collection.edges) {
      const node = object(object(rawEdge)?.node);
      if (!node || typeof node.id !== "string" || !node.id.trim() ||
          typeof node.text !== "string" || node.channelId !== config.channelId ||
          !allowedStatus.has(String(node.status)) || ids.has(node.id))
        throw Error("BUFFER_POST_UNTRUSTED");
      ids.add(node.id);
      posts.push({
        id: node.id, text: node.text.slice(0, 6000),
        status: node.status as BufferReadStatus,
        dueAt: optionalIso(node.dueAt),
        sentAt: optionalIso(node.sentAt),
        createdAt: optionalIso(node.createdAt)
      });
    }
    pageCount++;
    if (!info.hasNextPage) { truncated = false; break; }
    const next = info.endCursor;
    if (typeof next !== "string" || !cursorPattern.test(next) || cursors.has(next))
      throw Error("BUFFER_PAGINATION_UNSAFE");
    cursors.add(next);
    after = next;
  }
  return {
    provider:"buffer", readOnly:true, organizationId:config.organizationId,
    channelId:config.channelId, observedAt, posts, pageCount, truncated,
    crossProviderCoverageComplete:false
  };
}
