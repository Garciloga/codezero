// Nara triage for Service 360°: local, deterministic analysis of a ticket's text.
// Nothing leaves the platform and nothing is stored; results are suggestions an agent reviews.
import type { Service360Locale } from "./values.ts";
import LEXICON from "./nara-triage-lexicon.json" with { type: "json" };

export const INTENTS = ["billing", "technical", "account", "order", "cancellation", "complaint", "information"] as const;
export const SENTIMENTS = ["negative", "neutral", "positive"] as const;
export const URGENCIES = ["low", "normal", "high", "urgent"] as const;
export type Intent = typeof INTENTS[number];
export type Urgency = typeof URGENCIES[number];
export type Sentiment = typeof SENTIMENTS[number];

export type Triage = {
  language: Service360Locale | null;
  intent: Intent | null;
  intentScore: number;
  urgency: Urgency;
  sentiment: Sentiment;
  summary: string[];
  signals: string[];
};

const MAX_INPUT = 20_000;

// Stems are matched at word starts on accent-free lowercase text.
const LANGUAGE_WORDS = LEXICON.LANGUAGE_WORDS as Record<Service360Locale, string[]>;

const INTENT_STEMS = LEXICON.INTENT_STEMS as Record<Intent, string[]>;

const URGENT_STEMS = LEXICON.URGENT_STEMS;
const HIGH_STEMS = LEXICON.HIGH_STEMS;
const LOW_STEMS = LEXICON.LOW_STEMS;

const NEGATIVE_STEMS = LEXICON.NEGATIVE_STEMS;
const POSITIVE_STEMS = LEXICON.POSITIVE_STEMS;
const NEGATORS = LEXICON.NEGATORS;

export function normalizeText(input: string) {
  return input.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’`]/g, "'");
}

function words(text: string) {
  return text.match(/[a-z0-9']+/g) ?? [];
}

function countStems(text: string, stems: readonly string[]) {
  let hits = 0;
  const found: string[] = [];
  for (const stem of stems) {
    const pattern = new RegExp(`(^|[^a-z0-9])${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g");
    const count = text.match(pattern)?.length ?? 0;
    if (count) { hits += count; found.push(stem); }
  }
  return { hits, found };
}

export function detectLanguage(text: string): Service360Locale | null {
  const tokens = words(normalizeText(text));
  if (tokens.length < 3) return null;
  let best: Service360Locale | null = null;
  let bestScore = 0;
  let second = 0;
  for (const [language, list] of Object.entries(LANGUAGE_WORDS) as [Service360Locale, string[]][]) {
    const set = new Set(list);
    const score = tokens.filter((token) => set.has(token)).length;
    if (score > bestScore) { second = bestScore; bestScore = score; best = language; }
    else if (score > second) second = score;
  }
  return bestScore >= 2 && bestScore > second ? best : null;
}

function sentimentOf(text: string, original: string): Sentiment {
  const tokens = words(text);
  let score = 0;
  tokens.forEach((token, index) => {
    const negated = tokens.slice(Math.max(0, index - 2), index).some((word) => NEGATORS.includes(word));
    if (NEGATIVE_STEMS.some((stem) => token.startsWith(stem))) score += negated ? 0 : -1;
    else if (POSITIVE_STEMS.some((stem) => token.startsWith(stem))) score += negated ? -1 : 1;
  });
  const exclamations = (text.match(/!{2,}/g) ?? []).length;
  const shouting = (original.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇÀÈ]{4,}\b/g) ?? []).length >= 2 ? 1 : 0;
  score -= exclamations + shouting;
  return score <= -1 ? "negative" : score >= 2 ? "positive" : "neutral";
}

// Extractive summary: up to two sentences that carry the most intent and urgency terms.
function summarize(original: string, terms: string[]) {
  const sentences = original.split(/\n+/).flatMap((line) => line.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/))
    .map((s) => s.trim()).filter((s) => s.length >= 12);
  if (!sentences.length) return original.trim() ? [Array.from(original.trim()).slice(0, 200).join("")] : [];
  const normalizedSentences = sentences.map(normalizeText);
  const ranked = sentences.map((sentence, index) => ({
    sentence, index,
    score: terms.reduce((total, term) => total + (normalizedSentences[index].includes(term) ? 2 : 0), 0) + (index === 0 ? 1 : 0),
  })).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 2).sort((a, b) => a.index - b.index);
  return ranked.map(({ sentence }) => Array.from(sentence).slice(0, 240).join(""));
}

export function analyzeTicket(input: { subject?: string | null; body?: string | null }): Triage {
  const original = `${input.subject ?? ""}\n${input.body ?? ""}`.slice(0, MAX_INPUT);
  const text = normalizeText(original);
  const scores = INTENTS.map((intent) => ({ intent, ...countStems(text, INTENT_STEMS[intent]) }))
    .sort((a, b) => b.hits - a.hits || INTENTS.indexOf(a.intent) - INTENTS.indexOf(b.intent));
  const top = scores[0];
  const total = scores.reduce((sum, entry) => sum + entry.hits, 0);
  const low = countStems(text, LOW_STEMS);
  // "not urgent" phrases must not count as urgency signals.
  const calm = LOW_STEMS.reduce((value, phrase) => value.split(phrase).join(" "), text);
  const urgent = countStems(calm, URGENT_STEMS);
  const high = countStems(calm, HIGH_STEMS);
  const sentiment = sentimentOf(text, original);
  let urgency: Urgency = "normal";
  if (urgent.hits) urgency = urgent.hits >= 2 || sentiment === "negative" ? "urgent" : "high";
  else if (high.hits) urgency = high.hits >= 2 && sentiment === "negative" ? "urgent" : "high";
  else if (low.hits) urgency = "low";
  if (urgency === "normal" && sentiment === "negative" && top?.intent === "complaint") urgency = "high";
  const intent = top && top.hits > 0 ? top.intent : null;
  const signals = [...new Set([...(intent ? top.found : []), ...urgent.found, ...high.found])].slice(0, 6);
  return {
    language: detectLanguage(original),
    intent,
    intentScore: intent && total ? Math.round((top.hits / total) * 100) : 0,
    urgency,
    sentiment,
    summary: summarize(original, signals),
    signals,
  };
}

export const TRIAGE_REPORT_LIMIT = 500;
export type TriageReport = {
  sample: number;
  truncated: boolean;
  intents: Record<Intent | "none", number>;
  sentiments: Record<Sentiment, number>;
  urgencies: Record<Urgency, number>;
  negativeByIntent: Record<Intent | "none", number>;
};

// Aggregates the same local triage over a bounded set of tickets; counts only, no text.
export function triageReport(tickets: readonly { subject?: string | null; description?: string | null }[], limit = TRIAGE_REPORT_LIMIT): TriageReport {
  const zero = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
  const report: TriageReport = {
    sample: 0, truncated: tickets.length > limit,
    intents: zero([...INTENTS, "none"] as const), sentiments: zero(SENTIMENTS), urgencies: zero(URGENCIES),
    negativeByIntent: zero([...INTENTS, "none"] as const),
  };
  for (const ticket of tickets.slice(0, limit)) {
    const result = analyzeTicket({ subject: ticket.subject, body: ticket.description });
    const intent = result.intent ?? "none";
    report.sample += 1;
    report.intents[intent] += 1;
    report.sentiments[result.sentiment] += 1;
    report.urgencies[result.urgency] += 1;
    if (result.sentiment === "negative") report.negativeByIntent[intent] += 1;
  }
  return report;
}

export function triageReportCsv(report: TriageReport, labels: { dimension: string; value: string; tickets: string; negative: string },
  extra: { previous?: TriageReport; days?: readonly TriageDay[] } = {}) {
  const rows = [[labels.dimension, labels.value, labels.tickets, labels.negative]];
  for (const intent of [...INTENTS, "none"] as const) rows.push(["intent", intent, String(report.intents[intent]), String(report.negativeByIntent[intent])]);
  for (const sentiment of SENTIMENTS) rows.push(["sentiment", sentiment, String(report.sentiments[sentiment]), ""]);
  for (const urgency of URGENCIES) rows.push(["urgency", urgency, String(report.urgencies[urgency]), ""]);
  rows.push(["sample", "total", String(report.sample), report.truncated ? "truncated" : ""]);
  if (extra.previous) {
    for (const intent of [...INTENTS, "none"] as const)
      rows.push(["previous_intent", intent, String(extra.previous.intents[intent]), String(extra.previous.negativeByIntent[intent])]);
    rows.push(["previous_sample", "total", String(extra.previous.sample), extra.previous.truncated ? "truncated" : ""]);
  }
  for (const point of extra.days ?? []) rows.push(["day", point.periodStart, String(point.sample), String(point.negative)]);
  return rows.map((row) => row.map((cell) => /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell).join(",")).join("\n") + "\n";
}

export type TriageDay = { periodStart: string; sample: number; negative: number; topIntent: Intent | null };

// Splits tickets into consecutive 24-hour buckets that start at the given ISO instants.
export function triageSeries(tickets: readonly { created_at: string; subject?: string | null; description?: string | null }[],
  periodStarts: readonly string[]): TriageDay[] {
  const day = 86_400_000;
  const buckets = periodStarts.map((periodStart) => ({ start: Date.parse(periodStart), tickets: [] as typeof tickets[number][] }));
  for (const ticket of tickets) {
    const at = Date.parse(ticket.created_at);
    const bucket = buckets.find(({ start }) => at >= start && at < start + day);
    if (bucket) bucket.tickets.push(ticket);
  }
  return buckets.map(({ start, tickets: items }, index) => {
    const report = triageReport(items);
    const ranked = INTENTS.map((intent) => [intent, report.intents[intent]] as const).sort((a, b) => b[1] - a[1]);
    return { periodStart: periodStarts[index], sample: report.sample, negative: report.sentiments.negative,
      topIntent: ranked[0][1] > 0 ? ranked[0][0] : null };
  });
}

export function negativeShare(report: TriageReport): number | null {
  return report.sample ? (report.sentiments.negative / report.sample) * 100 : null;
}
