import { triageTicket, type TriageMessage, type TriageTicket } from "../../../lib/nara/service360-triage";

type Language = "es" | "en" | "pt" | "fr";
const COPY: Record<Language, {
  title: string; facts: string; inferences: string; recommendations: string; none: string; disclaimer: string;
  inbound: (n: number) => string; outbound: (n: number) => string; noFirst: string;
  kind: Record<string, string>; value: Record<string, string>; rec: Record<string, string>;
}> = {
  es: { title: "Análisis de Nara", facts: "Hechos", inferences: "Inferencias orientativas", recommendations: "Recomendaciones", none: "Sin evidencia suficiente.",
    disclaimer: "Nara analiza solo el texto de este ticket, sin modelos externos. Ninguna recomendación se aplica sin tu acción.",
    inbound: (n) => `${n} mensaje(s) del cliente`, outbound: (n) => `${n} respuesta(s) del equipo`, noFirst: "Sin primera respuesta",
    kind: { intent: "Intención", sentiment: "Sentimiento", language: "Idioma", sla_risk: "Riesgo de SLA", duplicate: "Posible duplicado" },
    value: { billing: "facturación", cancellation: "cancelación", access: "acceso", delivery: "entrega", technical: "técnica", information: "información", negative: "negativo", positive: "positivo", mixed: "mixto", at_risk: "en riesgo", breached: "vencido" },
    rec: { priority: "Considera subir la prioridad a alta", assignment: "Agente disponible con capacidad sugerido", training: "Revisar capacitación por reaperturas", reply: "Busca evidencia en artículos antes de responder" } },
  en: { title: "Nara analysis", facts: "Facts", inferences: "Orientative inferences", recommendations: "Recommendations", none: "Not enough evidence.",
    disclaimer: "Nara analyzes only this ticket's text, without external models. No recommendation is applied without your action.",
    inbound: (n) => `${n} customer message(s)`, outbound: (n) => `${n} team reply(ies)`, noFirst: "No first response",
    kind: { intent: "Intent", sentiment: "Sentiment", language: "Language", sla_risk: "SLA risk", duplicate: "Possible duplicate" },
    value: { billing: "billing", cancellation: "cancellation", access: "access", delivery: "delivery", technical: "technical", information: "information", negative: "negative", positive: "positive", mixed: "mixed", at_risk: "at risk", breached: "breached" },
    rec: { priority: "Consider raising priority to high", assignment: "Suggested available agent with capacity", training: "Review training due to reopenings", reply: "Search articles for evidence before replying" } },
  pt: { title: "Análise da Nara", facts: "Fatos", inferences: "Inferências orientativas", recommendations: "Recomendações", none: "Evidência insuficiente.",
    disclaimer: "A Nara analisa apenas o texto deste ticket, sem modelos externos. Nenhuma recomendação é aplicada sem sua ação.",
    inbound: (n) => `${n} mensagem(ns) do cliente`, outbound: (n) => `${n} resposta(s) da equipe`, noFirst: "Sem primeira resposta",
    kind: { intent: "Intenção", sentiment: "Sentimento", language: "Idioma", sla_risk: "Risco de SLA", duplicate: "Possível duplicado" },
    value: { billing: "faturamento", cancellation: "cancelamento", access: "acesso", delivery: "entrega", technical: "técnica", information: "informação", negative: "negativo", positive: "positivo", mixed: "misto", at_risk: "em risco", breached: "vencido" },
    rec: { priority: "Considere elevar a prioridade para alta", assignment: "Agente disponível com capacidade sugerido", training: "Revisar capacitação por reaberturas", reply: "Busque evidência nos artigos antes de responder" } },
  fr: { title: "Analyse de Nara", facts: "Faits", inferences: "Déductions indicatives", recommendations: "Recommandations", none: "Preuves insuffisantes.",
    disclaimer: "Nara analyse uniquement le texte de ce ticket, sans modèle externe. Aucune recommandation n'est appliquée sans votre action.",
    inbound: (n) => `${n} message(s) du client`, outbound: (n) => `${n} réponse(s) de l'équipe`, noFirst: "Aucune première réponse",
    kind: { intent: "Intention", sentiment: "Sentiment", language: "Langue", sla_risk: "Risque SLA", duplicate: "Doublon possible" },
    value: { billing: "facturation", cancellation: "résiliation", access: "accès", delivery: "livraison", technical: "technique", information: "information", negative: "négatif", positive: "positif", mixed: "mitigé", at_risk: "à risque", breached: "dépassé" },
    rec: { priority: "Envisagez de passer la priorité à haute", assignment: "Agent disponible avec capacité suggéré", training: "Revoir la formation en raison des réouvertures", reply: "Cherchez des preuves dans les articles avant de répondre" } },
};

export default function NaraTriage({ language, ticket, messages, neighbors, now }: {
  language: Language; ticket: Omit<TriageTicket, "messages" | "firstResponseAt">; messages: TriageMessage[]; neighbors: { id: string; subject: string }[]; now: Date;
}) {
  const t = COPY[language];
  const firstResponseAt = messages.filter((m) => m.direction === "outbound").map((m) => m.at).sort()[0] ?? null;
  const result = triageTicket({ ...ticket, messages, firstResponseAt }, { now, neighbors });
  const inbound = messages.filter((m) => m.direction === "inbound").length;
  const subjects = new Map(neighbors.map((n) => [n.id, n.subject]));
  return <section aria-label={t.title}>
    <h3>{t.title}</h3>
    <h4>{t.facts}</h4>
    <ul><li>{t.inbound(inbound)} · {t.outbound(messages.length - inbound)}</li>{!firstResponseAt && <li>{t.noFirst}</li>}</ul>
    <h4>{t.inferences}</h4>
    {result.inferences.length ? <ul>{result.inferences.map((item, index) => <li key={index}>
      {t.kind[item.kind]}: {item.kind === "duplicate" ? subjects.get(item.value) : t.value[item.value] ?? item.value}
      {item.evidence[0] && item.kind !== "duplicate" && <q> {item.evidence[0].text}</q>}
    </li>)}</ul> : <p>{t.none}</p>}
    <h4>{t.recommendations}</h4>
    {result.recommendations.filter((r) => r.kind !== "assignment").length ? <ul>{result.recommendations.filter((r) => r.kind !== "assignment").map((r) => <li key={r.kind}>{t.rec[r.kind]}</li>)}</ul> : <p>{t.none}</p>}
    <p><small>{t.disclaimer}</small></p>
  </section>;
}
