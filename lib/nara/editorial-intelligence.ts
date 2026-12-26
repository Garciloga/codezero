/**
 * Nara editorial intelligence v0.1.
 *
 * Free, deterministic copy generation: no external model, API call or claim
 * that a feature has been deployed. Only verified data from server adapters
 * may influence ranking. A plan is NOT permission to publish.
 */
import type { Target } from "./publication-authoring";

export type EditorialTopic = "decisions" | "teams" | "growth" | "talent";
export type EditorialSignal = Readonly<{
  source: "buffer" | "metricool";
  channel: Target["channel"];
  topic: EditorialTopic;
  impressions: number;
  interactions: number;
  observedAt: string;
}>;
export type EditorialHistory = Readonly<{
  channel: Target["channel"];
  topic: EditorialTopic;
  date: string;
}>;
export type EditorialIdea = Readonly<{
  id: string;
  topic: EditorialTopic;
  channel: Target["channel"];
  provider: Target["provider"];
  accountId: string;
  accountIdentity: string;
  locale: "es" | "en";
  format: "text" | "media_script";
  text: string;
  reason: string;
  textOnlyEligible: boolean;
  requiresExternalReconciliation: true;
}>;
export type EditorialPlan = Readonly<{
  generatedAt: string;
  source: "deterministic_templates";
  externalCoverageComplete: false;
  metricsAvailable: boolean;
  autonomousDispatchAllowed: false;
  ideas: readonly EditorialIdea[];
  warnings: readonly string[];
}>;

const publicUrl = "https://garciloga.com";
const topics: readonly EditorialTopic[] =
  ["decisions","teams","growth","talent"];
const contentLibrary: Record<EditorialTopic,Record<"es"|"en",{hook:string;body:string;question:string}>> = {
  decisions: {
    es:{hook:"Cada decisión abre un camino.",body:"Tomar una decisión es también pensar en sus consecuencias y en lo que podemos aprender de ellas.",question:"¿Qué decisión cambió tu manera de trabajar?"},
    en:{hook:"Every decision opens a path.",body:"Making a decision also means thinking about its consequences and what we can learn from them.",question:"What decision changed the way you work?"}
  },
  teams: {
    es:{hook:"Los equipos crecen cuando aprenden juntos.",body:"Una conversación sobre fortalezas, responsabilidades y oportunidades de desarrollo puede abrir nuevas perspectivas.",question:"¿Qué aprendizaje compartirías hoy con tu equipo?"},
    en:{hook:"Teams grow when they learn together.",body:"A conversation about strengths, responsibilities and development opportunities can open new perspectives.",question:"What would you share with your team today?"}
  },
  growth: {
    es:{hook:"El progreso no siempre es una línea recta.",body:"Reconocer pequeños avances y revisar lo que podemos mejorar también forma parte del desarrollo profesional.",question:"¿Cuál fue tu aprendizaje más útil de esta semana?"},
    en:{hook:"Progress is not always a straight line.",body:"Recognizing small wins and reflecting on what we can improve is part of professional growth.",question:"What was your most useful lesson this week?"}
  },
  talent: {
    es:{hook:"Detrás de cada trayectoria hay más que un currículum.",body:"Escuchar experiencias, capacidades y aspiraciones puede enriquecer la conversación sobre talento.",question:"¿Qué cualidad valoras más al conocer un perfil profesional?"},
    en:{hook:"There is more to a career than a résumé.",body:"Learning about experiences, abilities and aspirations can enrich conversations about talent.",question:"What do you value most when getting to know a professional?"}
  }
};
const hashtagByTopic: Record<EditorialTopic,string> = {
  decisions:"#Decisiones #Aprendizaje",
  teams:"#Equipos #Desarrollo",
  growth:"#CrecimientoProfesional #Aprendizaje",
  talent:"#Talento #CarreraProfesional"
};
const tagEn: Record<EditorialTopic,string> = {
  decisions:"#Decisions #Learning",
  teams:"#Teams #Development",
  growth:"#ProfessionalGrowth #Learning",
  talent:"#Talent #Careers"
};

export function composeEditorialText(
  topic: EditorialTopic, locale: "es"|"en", channel: Target["channel"]
): string {
  const copy = contentLibrary[topic]?.[locale];
  if (!copy || !["linkedin","facebook","instagram","tiktok"].includes(channel))
    throw Error("EDITORIAL_TOPIC_INVALID");
  const mediaPrompt = channel === "instagram" || channel === "tiktok";
  const intro = mediaPrompt
    ? (locale === "es" ? "Idea de guion para una pieza visual:" : "Idea for a visual post:")
    : "";
  const callToAction = locale === "es"
    ? "Explora Garciloga: " + publicUrl
    : "Explore Garciloga: " + publicUrl;
  return [intro,copy.hook,copy.body,copy.question,callToAction,
    locale==="es"?hashtagByTopic[topic]:tagEn[topic]]
    .filter(Boolean).join("\n\n");
}
/** Recognize only our own previously generated, deterministic concepts. */
export function inferEditorialTopic(text: string): EditorialTopic | null {
  for (const topic of topics) {
    if (text.includes(contentLibrary[topic].es.hook) ||
        text.includes(contentLibrary[topic].en.hook)) return topic;
  }
  return null;
}

export function usableEditorialSignals(
  signals: readonly EditorialSignal[], at: string
): EditorialSignal[] {
  const timestamp = Date.parse(at);
  if (!Number.isFinite(timestamp)) throw Error("EDITORIAL_DATE_INVALID");
  return signals.filter(s => {
    const time = Date.parse(s.observedAt);
    return topics.includes(s.topic) &&
      ["buffer","metricool"].includes(s.source) &&
      ["linkedin","facebook","instagram","tiktok"].includes(s.channel) &&
      Number.isFinite(time) && time <= timestamp &&
      timestamp-time <= 30*24*60*60_000 &&
      Number.isSafeInteger(s.impressions) && s.impressions >= 100 &&
      Number.isSafeInteger(s.interactions) && s.interactions >= 0 &&
      s.interactions <= s.impressions;
  });
}
function topicScore(
  topic: EditorialTopic, channel: Target["channel"],
  history: readonly EditorialHistory[], signals: readonly EditorialSignal[]
): number {
  // Safe cold-start, not a promise of data-driven success.
  const base = 0.08 - topics.indexOf(topic)*0.001;
  const last = history.slice(-8);
  const repetitions = last.filter(h=>h.topic===topic).length;
  const channelSamples = signals.filter(s=>s.topic===topic&&s.channel===channel);
  const performance = channelSamples.length === 0 ? 0
    : channelSamples.reduce((sum,s)=>sum+s.interactions,0) /
      channelSamples.reduce((sum,s)=>sum+s.impressions,0);
  const sampleBoost = channelSamples.length === 0 ? 0 : Math.min(performance,0.15);
  return base + sampleBoost - repetitions*0.09;
}
/**
 * Return up to three zero-spend original concepts. Suggestions alone never
 * count as available publishing slots: external inventory may be incomplete.
 */
export function planOrganicEditorial(input: Readonly<{
  targets: readonly Target[];
  history: readonly EditorialHistory[];
  signals: readonly EditorialSignal[];
  at: string;
  maxIdeas?: number;
}>): EditorialPlan {
  if (!Number.isFinite(Date.parse(input.at))) throw Error("EDITORIAL_DATE_INVALID");
  const maxIdeas = input.maxIdeas ?? 3;
  if (!Number.isFinite(maxIdeas) || !Number.isInteger(maxIdeas)) throw Error("EDITORIAL_LIMIT_INVALID");
  const count = Math.min(3,Math.max(0,maxIdeas));
  const targets = input.targets.filter(t=>
    ["linkedin","facebook","instagram","tiktok"].includes(t.channel) &&
    ["buffer","metricool"].includes(t.provider) && Boolean(t.accountIdentity));
  const filtered = usableEditorialSignals(input.signals,input.at);
  const choices: EditorialIdea[]=[];
  const usedTopics = new Set<EditorialTopic>();
  const usedAccounts = new Set<string>();
  for (let n=0; n<count; n++) {
    const candidates = targets.flatMap(t=>topics.filter(topic=>!usedTopics.has(topic)).map(topic=>({
      target:t,topic,score:topicScore(topic,t.channel,input.history,filtered) +
        (usedAccounts.has(t.accountIdentity)?-0.12:0)
    })));
    candidates.sort((a,b)=>b.score-a.score ||
      a.target.channel.localeCompare(b.target.channel) ||
      a.topic.localeCompare(b.topic));
    const pick=candidates[0];
    if (!pick) break;
    const locale: "es"|"en" = choices.length%2===0?"es":"en";
    const textOnlyEligible = pick.target.channel==="linkedin"||pick.target.channel==="facebook";
    choices.push({
      id: "idea-"+String(choices.length+1),
      topic:pick.topic, channel:pick.target.channel,
      provider:pick.target.provider, accountId:pick.target.accountId,
      accountIdentity:pick.target.accountIdentity,locale,
      format:textOnlyEligible?"text":"media_script",
      text:composeEditorialText(pick.topic,locale,pick.target.channel),
      reason:filtered.some(s=>s.topic===pick.topic&&s.channel===pick.target.channel)
        ? "Señal orgánica reciente y verificable; no predice resultados."
        : "Rotación editorial sin métricas suficientes para este tema y canal.",
      textOnlyEligible,
      requiresExternalReconciliation:true
    });
    usedTopics.add(pick.topic);
    usedAccounts.add(pick.target.accountIdentity);
  }
  const warnings=[
    "La agenda de Buffer/Metricool debe conciliarse antes de programar: no se ha verificado cobertura externa completa.",
    "Las ideas para Instagram y TikTok requieren un recurso visual auténtico; una descripción textual no es un video ni una imagen.",
    "No hay gasto, anuncios ni publicación automática desde este plan."
  ];
  return {generatedAt:input.at,source:"deterministic_templates",
    externalCoverageComplete:false,metricsAvailable:filtered.length>0,
    autonomousDispatchAllowed:false,ideas:choices,warnings};
}
