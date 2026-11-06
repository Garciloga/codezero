import type { ExternalObservation } from "./external-reconciliation.ts";
import type { Target } from "./publication-authoring.ts";

/**
 * Pure read-side parsers for provider responses. These functions make NO requests
 * to providers and cannot send, schedule or confirm a publication.
 *
 * Crucial: getScheduledPosts and a Buffer post-list page are subsets of provider
 * activity. Their output must NEVER be treated as full reconciliation coverage.
 */
type ParsingResult = Readonly<{
  observations: ExternalObservation[];
  complete: false;
  invalidRows: number;
  hasMore: boolean | null;
  reason: "scheduled_posts_only" | "single_buffer_page";
}>;
const object = (x: unknown): Record<string, unknown> | null =>
  x !== null && typeof x === "object" && !Array.isArray(x)
    ? x as Record<string, unknown> : null;
const value = (x: unknown): string | null =>
  typeof x === "string" && x.trim().length > 0 ? x : null;
const asId = (x: unknown): string | null =>
  typeof x === "number" && Number.isSafeInteger(x) && x !== 0 ? String(x) : value(x);
const iso = (x: string): boolean => Number.isFinite(Date.parse(x));
const bufferStatuses: Record<string,ExternalObservation["status"]> = {
  scheduled:"scheduled", sending:"sending", sent:"unknown",
  failed:"unknown", error:"unknown", draft:"unknown", cancelled:"cancelled"
};
const metricoolStatuses: Record<string,ExternalObservation["status"]> = {
  PENDING:"scheduled", SCHEDULED:"scheduled", SENDING:"sending",
  PUBLISHED:"published", SENT:"unknown", ERROR:"unknown",
  FAILED:"unknown", DRAFT:"unknown", CANCELLED:"cancelled"
};

export function parseBufferPostPage(
  raw: unknown, target: Target, observedAt: string
): ParsingResult {
  if (target.provider !== "buffer" || !iso(observedAt))
    throw Error("INVALID_BUFFER_TARGET");
  const result = object(raw);
  const edges = result?.edges;
  const pageInfo = object(result?.pageInfo);
  if (!Array.isArray(edges) || !pageInfo || typeof pageInfo.hasNextPage !== "boolean")
    throw Error("INVALID_BUFFER_RESPONSE");
  const observations: ExternalObservation[] = [];
  let invalidRows = 0;
  for (const edge of edges) {
    const node = object(object(edge)?.node);
    const id = asId(node?.id), text = value(node?.text);
    const status = value(node?.status);
    if (!node || !id || !text || !status || !bufferStatuses[status] ||
        node.channelId !== target.accountId || node.channelService !== target.channel) {
      invalidRows++; continue;
    }
    observations.push({
      provider:"buffer", channel:target.channel, accountIdentity:target.accountIdentity,
      externalId:id, text, status:bufferStatuses[status], observedAt
    });
  }
  return {observations,complete:false,invalidRows,hasMore:pageInfo.hasNextPage,
    reason:"single_buffer_page"};
}

export function parseMetricoolScheduledPosts(
  raw: unknown, target: Target, observedAt: string
): ParsingResult {
  if (target.provider !== "metricool" || !iso(observedAt))
    throw Error("INVALID_METRICOOL_TARGET");
  const result = object(raw);
  if (!Array.isArray(result?.data))
    throw Error("INVALID_METRICOOL_RESPONSE");
  const observations: ExternalObservation[]=[];
  let invalidRows=0;
  for (const rawPost of result.data) {
    const post=object(rawPost);
    const externalId=asId(post?.uuid) ?? asId(post?.id); // UUID stays stable on edit.
    const text=value(post?.text);
    const providers=post?.providers;
    if (!post || !externalId || !text || !Array.isArray(providers)) {
      invalidRows++; continue;
    }
    const matching=providers.filter(p=>object(p)?.network===target.channel);
    if (matching.length !== 1) {
      // Other networks are irrelevant; a same-network duplicate is ambiguous.
      if (matching.length > 1) invalidRows++;
      continue;
    }
    const status=value(object(matching[0])?.status)?.toUpperCase();
    if (!status || !metricoolStatuses[status]) {
      invalidRows++; continue;
    }
    observations.push({
      provider:"metricool", channel:target.channel, accountIdentity:target.accountIdentity,
      externalId,text,status:metricoolStatuses[status],observedAt
    });
  }
  // Metricool's date-scoped planner may also include PUBLISHED entries.
  // Such statuses are observations, NOT independent delivery receipts.
  return {observations,complete:false,invalidRows,hasMore:null,
    reason:"scheduled_posts_only"};
}
