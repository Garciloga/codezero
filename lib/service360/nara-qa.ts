// Nara assisted QA: local, deterministic score suggestions for the v1 quality form.
// Suggestions never record a review; a supervisor chooses every score.
import LEXICON from "./nara-qa-lexicon.json" with { type: "json" };
import { analyzeTicket, normalizeText } from "./nara-triage.ts";

export const QA_REASONS = [
  "readableLength", "tooShort", "tooLong", "longSentences", "shouting",
  "resolvedStatus", "openStatus", "addressesTopic", "nextSteps", "noReply",
  "greeting", "closing", "empathy", "missingEmpathy", "sensitiveRequest",
] as const;
export type QaReason = typeof QA_REASONS[number];
export type QaCriterion = "clarity" | "resolution" | "protocol";
export type QaSuggestion = Record<QaCriterion, { score: number; reasons: QaReason[] }>;

const clamp = (value: number) => Math.max(0, Math.min(4, Math.round(value)));
const has = (text: string, stems: readonly string[]) => stems.some((stem) => text.includes(stem));

export function suggestQualityScores(input: {
  customer: { subject?: string | null; body?: string | null };
  replies: readonly string[];
  status: string;
}): QaSuggestion | null {
  const replies = input.replies.map((reply) => reply.trim()).filter(Boolean).slice(0, 20);
  if (!replies.length) return null;
  const joined = replies.join("\n").slice(0, 20_000);
  const text = normalizeText(joined);
  const customer = analyzeTicket(input.customer);

  // Clarity: readable length, sentence length and no shouting.
  const clarityReasons: QaReason[] = [];
  let clarity = 2;
  const longest = Math.max(...replies.map((reply) => reply.length));
  const shortest = Math.min(...replies.map((reply) => reply.length));
  if (shortest < 25) { clarity -= 1; clarityReasons.push("tooShort"); }
  else if (longest > 1500) { clarity -= 1; clarityReasons.push("tooLong"); }
  else { clarity += 1; clarityReasons.push("readableLength"); }
  const sentences = joined.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean);
  const averageWords = sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0) / Math.max(1, sentences.length);
  if (averageWords > 30) { clarity -= 1; clarityReasons.push("longSentences"); }
  else clarity += 1;
  if ((joined.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇÀÈ]{4,}\b/g) ?? []).length >= 3 || /!{2,}/.test(joined)) { clarity -= 1; clarityReasons.push("shouting"); }

  // Resolution: final status, topic coverage and concrete next steps.
  const resolutionReasons: QaReason[] = [];
  let resolution = 0;
  if (input.status === "resolved" || input.status === "closed") { resolution += 2; resolutionReasons.push("resolvedStatus"); }
  else resolutionReasons.push("openStatus");
  const replyIntent = analyzeTicket({ body: joined }).intent;
  if (customer.intent && replyIntent === customer.intent) { resolution += 1; resolutionReasons.push("addressesTopic"); }
  if (has(text, LEXICON.nextSteps)) { resolution += 1; resolutionReasons.push("nextSteps"); }

  // Protocol: greeting, closing, empathy when the customer is upset, no sensitive data requests.
  const protocolReasons: QaReason[] = [];
  let protocol = 1;
  const first = normalizeText(replies[0].slice(0, 120));
  const last = normalizeText(replies[replies.length - 1].slice(-200));
  if (has(first, LEXICON.greetings)) { protocol += 1; protocolReasons.push("greeting"); }
  if (has(last, LEXICON.closings)) { protocol += 1; protocolReasons.push("closing"); }
  if (customer.sentiment === "negative") {
    if (has(text, LEXICON.empathy)) { protocol += 1; protocolReasons.push("empathy"); }
    else { protocol -= 1; protocolReasons.push("missingEmpathy"); }
  } else protocol += 1;
  if (has(text, LEXICON.sensitive)) { protocol = Math.min(protocol, 1) - 1; protocolReasons.push("sensitiveRequest"); }

  return {
    clarity: { score: clamp(clarity), reasons: clarityReasons },
    resolution: { score: clamp(resolution), reasons: resolutionReasons },
    protocol: { score: clamp(protocol), reasons: protocolReasons },
  };
}
