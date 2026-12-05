/**
 * Nara triage for Service 360°: deterministic, local analysis of a ticket's own
 * messages. No external model is called. Output separates facts (observed in the
 * ticket), inferences (orientative signals with their evidence) and
 * recommendations (never executed automatically; an authorized person decides).
 */
export type TriageMessage = { direction: "inbound" | "outbound"; body: string; at: string };
export type TriageTicket = {
  id: string; subject: string; priority: "low" | "normal" | "high" | "urgent"; status: string;
  createdAt: string; dueAt?: string | null; firstResponseAt?: string | null; reopenedCount?: number; messages: TriageMessage[];
};
export type TriageAgent = { id: string; languages: string[]; skills: string[]; openTickets: number; capacity: number; available: boolean };

type Evidence = { text: string; source: "subject" | "message" | "ticket" };
export type Inference = { kind: "intent" | "sentiment" | "language" | "sla_risk" | "duplicate"; value: string; confidence: "low" | "medium"; evidence: Evidence[] };
export type Recommendation = { kind: "priority" | "assignment" | "training" | "reply"; value: string; reason: string; requiresApproval: true };
export type Triage = { facts: string[]; inferences: Inference[]; recommendations: Recommendation[]; disclaimer: string };

const INTENTS: Record<string, RegExp> = {
  billing: /\b(factura|cobro|cargo|pago|reembolso|invoice|charge|refund|payment|fatura|cobrança|paiement|facture|rembours)/i,
  cancellation: /\b(cancelar|cancelaci|baja|cancel|unsubscribe|cancelamento|résili|annuler)/i,
  access: /\b(contraseña|acceso|iniciar sesi|login|password|senha|mot de passe|bloquead|locked)/i,
  delivery: /\b(entrega|env[ií]o|paquete|delivery|shipping|tracking|livraison|colis)/i,
  technical: /\b(error|falla|no funciona|bug|crash|broken|não funciona|ne fonctionne)/i,
  information: /\b(informaci[oó]n|cotizaci|precio|horario|information|quote|price|prix|preço)/i,
};
const NEGATIVE = /\b(molest|enoj|furios|p[eé]sim|terrible|inaceptable|queja|demand|angry|awful|unacceptable|complaint|horr[ií]vel|inaceitável|inadmissible|furieux|nunca|never|otra vez|again)\b|!{2,}/gi;
const POSITIVE = /\b(gracias|excelente|perfecto|thanks|great|perfect|obrigad|merci|parfait)\b/gi;
const URGENT = /\b(urgente|inmediat|hoy mismo|urgent|asap|immediately|imediato|immédiat)\b/i;
const LANG: Record<string, RegExp> = {
  es: /\b(el|la|los|que|por|para|gracias|hola|no|está)\b/gi, en: /\b(the|and|is|please|thanks|hello|not|my)\b/gi,
  pt: /\b(não|obrigad|olá|você|está|para|com|meu)\b/gi, fr: /\b(le|les|est|merci|bonjour|pas|pour|avec)\b/gi,
};

const clip = (text: string) => (text.length > 140 ? text.slice(0, 137) + "…" : text);
const hours = (from: string, to: number) => (to - Date.parse(from)) / 3_600_000;

export function triageTicket(ticket: TriageTicket, options: { now?: Date; agents?: TriageAgent[]; neighbors?: { id: string; subject: string }[] } = {}): Triage {
  const now = (options.now ?? new Date()).getTime();
  const inbound = ticket.messages.filter((message) => message.direction === "inbound");
  const corpus = [ticket.subject, ...inbound.map((message) => message.body)].join("\n");
  const facts = [
    `Prioridad registrada: ${ticket.priority}. Estado: ${ticket.status}.`,
    `${inbound.length} mensaje(s) del cliente y ${ticket.messages.length - inbound.length} respuesta(s) del equipo.`,
    ticket.firstResponseAt ? `Primera respuesta a las ${hours(ticket.createdAt, Date.parse(ticket.firstResponseAt)).toFixed(1)} h.` : "Sin primera respuesta registrada.",
  ];
  if (ticket.reopenedCount) facts.push(`Reabierto ${ticket.reopenedCount} vez/veces.`);
  if (ticket.dueAt) facts.push(`Vencimiento del SLA: ${ticket.dueAt}.`);

  const inferences: Inference[] = [];
  const evidenceFor = (pattern: RegExp): Evidence[] => [ticket.subject, ...inbound.map((message) => message.body)]
    .map((text, index) => ({ text, source: index === 0 ? "subject" as const : "message" as const }))
    .filter(({ text }) => new RegExp(pattern.source, pattern.flags.replace("g", "")).test(text)).slice(0, 2).map((item) => ({ ...item, text: clip(item.text) }));

  const intentHits = Object.entries(INTENTS).map(([intent, pattern]) => ({ intent, evidence: evidenceFor(pattern) })).filter((hit) => hit.evidence.length);
  if (intentHits.length) inferences.push({ kind: "intent", value: intentHits[0].intent, confidence: intentHits.length === 1 ? "medium" : "low", evidence: intentHits[0].evidence });

  const negative = corpus.match(NEGATIVE)?.length ?? 0;
  const positive = corpus.match(POSITIVE)?.length ?? 0;
  if (negative || positive) {
    inferences.push({ kind: "sentiment", value: negative > positive ? "negative" : positive > negative ? "positive" : "mixed", confidence: "low",
      evidence: evidenceFor(negative >= positive ? NEGATIVE : POSITIVE) });
  }
  const langScores = Object.entries(LANG).map(([lang, pattern]) => [lang, corpus.match(pattern)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]);
  if (langScores[0][1] >= 2 && langScores[0][1] > langScores[1][1]) inferences.push({ kind: "language", value: langScores[0][0], confidence: "medium", evidence: [] });

  const open = !["resolved", "closed"].includes(ticket.status);
  if (open && ticket.dueAt) {
    const total = Date.parse(ticket.dueAt) - Date.parse(ticket.createdAt);
    const left = Date.parse(ticket.dueAt) - now;
    if (left <= 0) inferences.push({ kind: "sla_risk", value: "breached", confidence: "medium", evidence: [{ text: `Vencido hace ${(-left / 3_600_000).toFixed(1)} h`, source: "ticket" }] });
    else if (total > 0 && left / total < 0.25) inferences.push({ kind: "sla_risk", value: "at_risk", confidence: "medium", evidence: [{ text: `Quedan ${(left / 3_600_000).toFixed(1)} h`, source: "ticket" }] });
  }

  const tokens = (text: string) => new Set(text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((word) => word.length > 3));
  const own = tokens(ticket.subject);
  for (const neighbor of options.neighbors ?? []) {
    if (neighbor.id === ticket.id) continue;
    const other = tokens(neighbor.subject);
    const shared = [...own].filter((word) => other.has(word)).length;
    const union = new Set([...own, ...other]).size;
    if (union && shared / union >= 0.6) inferences.push({ kind: "duplicate", value: neighbor.id, confidence: "low", evidence: [{ text: clip(neighbor.subject), source: "ticket" }] });
  }

  const recommendations: Recommendation[] = [];
  const angry = inferences.some((item) => item.kind === "sentiment" && item.value === "negative");
  const risk = inferences.find((item) => item.kind === "sla_risk");
  if (open && (URGENT.test(corpus) || risk || (angry && (ticket.reopenedCount ?? 0) > 0)) && !["high", "urgent"].includes(ticket.priority)) {
    recommendations.push({ kind: "priority", value: "high", reason: risk ? "Riesgo de incumplimiento del SLA." : "Señales de urgencia o insatisfacción reiterada en el texto del cliente.", requiresApproval: true });
  }
  const language = inferences.find((item) => item.kind === "language")?.value;
  const agent = (options.agents ?? []).filter((candidate) => candidate.available && candidate.openTickets < candidate.capacity && (!language || candidate.languages.includes(language)))
    .sort((a, b) => a.openTickets / a.capacity - b.openTickets / b.capacity || a.id.localeCompare(b.id))[0];
  if (open && agent) recommendations.push({ kind: "assignment", value: agent.id, reason: `Disponible, con capacidad${language ? ` e idioma ${language}` : ""}.`, requiresApproval: true });
  if ((ticket.reopenedCount ?? 0) >= 2) recommendations.push({ kind: "training", value: intentHits[0]?.intent ?? "general", reason: "Reaperturas repetidas: revisar resolución en primer contacto.", requiresApproval: true });
  if (open && !ticket.firstResponseAt) recommendations.push({ kind: "reply", value: "knowledge_search", reason: "Sin primera respuesta: buscar evidencia en artículos publicados antes de responder.", requiresApproval: true });

  return { facts, inferences, recommendations, disclaimer: "Las inferencias son orientativas y se basan solo en el texto del ticket. Ninguna recomendación se aplica sin una acción de una persona autorizada." };
}

/** Extractive summary: first customer message, latest customer message and latest team reply. */
export function summarizeConversation(messages: TriageMessage[]) {
  const sorted = [...messages].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const inbound = sorted.filter((message) => message.direction === "inbound");
  const outbound = sorted.filter((message) => message.direction === "outbound");
  return [
    inbound[0] && { label: "Solicitud inicial", text: clip(inbound[0].body) },
    inbound.length > 1 && { label: "Último mensaje del cliente", text: clip(inbound.at(-1)!.body) },
    outbound.length > 0 && { label: "Última respuesta del equipo", text: clip(outbound.at(-1)!.body) },
  ].filter(Boolean) as { label: string; text: string }[];
}

/** Recurring causes across tickets: intent frequency with at least `min` tickets. */
export function recurringCauses(tickets: TriageTicket[], min = 3) {
  const counts = new Map<string, number>();
  for (const ticket of tickets) {
    const intent = triageTicket(ticket).inferences.find((item) => item.kind === "intent")?.value;
    if (intent) counts.set(intent, (counts.get(intent) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= min).sort((a, b) => b[1] - a[1]).map(([intent, count]) => ({ intent, count, share: count / tickets.length }));
}
