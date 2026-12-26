import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';

/**
 * Garciloga Evolution · Frente 7 (Nara Desarrollo Profesional).
 * Functionally separate from Nara Soporte (branch feat/nara-0x, not modified here): this mode
 * only explains the person's OWN authorized progress and routes; support problems are handed to
 * Nara Soporte (/help), and account, permission or payment changes are refused with a link to the
 * controlled page — a conversational reply never performs them. Deterministic, no external AI.
 */
export const NARA_CAREER_CONTRACT_VERSION = 1 as const;
export type NaraLocale = 'es' | 'en' | 'pt' | 'fr';
export type Intent = 'progress' | 'next_step' | 'competency' | 'career' | 'evidence' | 'scenarios' | 'analytics' | 'navigation' | 'support' | 'restricted' | 'sensitive' | 'greeting' | 'unknown';
export type NaraContext = {
  /** Owner-private projections only (never another person's or organization-wide data). */
  evidenceCount: number; activeMonths: number; levelUps: number;
  nextFocus: {key: CompetencyKey; level: number} | null;
  levels: Partial<Record<CompetencyKey, number>>;
  validated: number; learning: number; certificates: number;
  isLeader: boolean;
};
export type NaraLink = {href: string; label: 'evolution' | 'career' | 'passport' | 'competencies' | 'prisma' | 'conversations' | 'impact' | 'challenges' | 'support' | 'account' | 'practice'};
export type NaraReply = {contractVersion: typeof NARA_CAREER_CONTRACT_VERSION; mode: 'career'; intent: Intent; key: string; values: (string | number)[]; competency: CompetencyKey | null; links: NaraLink[]};

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Order matters: safety and hand-offs first.
const RULES: [Intent, RegExp][] = [
  ['restricted', /\b(contrasena|password|senha|mot de passe|pago|pagar|payment|paiement|pagamento|factura|invoice|fatura|facture|reembolso|refund|rembourse|suscripcion|subscription|assinatura|abonnement|plan premium|cancelar (mi )?cuenta|delete (my )?account|excluir conta|supprimer (mon )?compte|permiso|permission|permissao|rol de|change (my )?role|admin(istrador)? de|hazme admin|make me admin)/],
  ['support', /\b(error|bug|falla|no funciona|not working|nao funciona|ne fonctionne pas|no carga|won.?t load|ticket|soporte|support|suporte|login|iniciar sesion|no puedo entrar|can.?t log ?in|nao consigo entrar|connexion)/],
  ['evidence', /\b(evidencia|evidence|evidencia|preuve|skillproof|certific|valid|simulaci|simulation|simulacao)/],
  ['analytics', /\b(analitic|analytics|analise|analyse|impacto|impact|mapa de calor|heat ?map|dashboard|indicador|metric)/],
  ['scenarios', /\b(escenario|scenario|cenario|conversaci|conversation|conversa|prisma|simular|practicar una situacion|role ?play)/],
  ['career', /\b(carrera|career|carreira|carriere|puesto|position|cargo|poste|ascenso|promotion|promocao|ruta|route|rota|parcours|objetivo profesional|goal)/],
  ['next_step', /\b(que (hago|practico|sigue)|que dois-je|o que devo|what should i|siguiente|next|proximo|prochain|recomienda|recommend|recomenda|recommande|mejorar|improve|melhorar|ameliorer)/],
  ['progress', /\b(progreso|progress|progresso|progres|evolucion|evolution|evolucao|avance|como voy|how am i doing|como estou|ou j.?en suis)/],
  ['navigation', /\b(donde|where|onde|ou trouver|como llego|how do i (find|get)|menu|pagina|page)/],
  ['greeting', /^(hola|hello|hi|ola|bonjour|salut|buenas)\b/],
];
const SENSITIVE = /(\b\d{13,19}\b)|(\b(cvv|cvc|nip|pin)\b\s*[:=]?\s*\d{3,6})|((contrasena|password|senha|mot de passe)\s*[:=]\s*\S+)/;

export function competencyIn(text: string, names: Record<CompetencyKey, string>): CompetencyKey | null {
  const t = fold(text);
  for (const k of Object.keys(COMPETENCIES) as CompetencyKey[]) {
    const words = fold(names[k]).split(/[\s,()/]+/).filter(w => w.length >= 5);
    if (t.includes(fold(k)) || words.some(w => t.includes(w))) return k;
  }
  return null;
}

export function classify(text: string, names: Record<CompetencyKey, string>): {intent: Intent; competency: CompetencyKey | null} {
  const raw = String(text ?? '').slice(0, 500), t = fold(raw);
  if (SENSITIVE.test(t)) return {intent: 'sensitive', competency: null};
  const hit = RULES.find(([, re]) => re.test(t));
  const competency = competencyIn(raw, names);
  if (hit) return {intent: hit[0], competency};
  return {intent: competency ? 'competency' : 'unknown', competency};
}

const L = (href: string, label: NaraLink['label']): NaraLink => ({href, label});
export function naraCareerReply(text: string, ctx: NaraContext, names: Record<CompetencyKey, string>): NaraReply {
  const {intent, competency} = classify(text, names);
  const reply = (key: string, values: (string | number)[], links: NaraLink[], c: CompetencyKey | null = null): NaraReply =>
    ({contractVersion: NARA_CAREER_CONTRACT_VERSION, mode: 'career', intent, key, values, competency: c, links});
  switch (intent) {
    case 'sensitive': return reply('sensitive', [], []);
    case 'restricted': return reply('restricted', [], [L('/profile', 'account'), L('/help', 'support')]);
    case 'support': return reply('support', [], [L('/help', 'support')]);
    case 'progress': return ctx.evidenceCount
      ? reply('progress', [ctx.evidenceCount, ctx.activeMonths, ctx.levelUps], [L('/mi-evolucion', 'evolution')])
      : reply('progress_empty', [], [L('/role-training', 'practice'), L('/mi-evolucion', 'evolution')]);
    case 'next_step': return ctx.nextFocus
      ? reply('next_step', [names[ctx.nextFocus.key], ctx.nextFocus.level], [L('/mi-carrera', 'career'), L('/role-training', 'practice')], ctx.nextFocus.key)
      : reply('next_step_empty', [], [L('/role-training', 'practice')]);
    case 'competency': case 'unknown':
      if (competency) return reply('competency', [names[competency], ctx.levels[competency] ?? 0], [L('/competencies', 'competencies'), L('/mi-carrera', 'career')], competency);
      return intent === 'unknown' ? reply('unknown', [], [L('/mi-evolucion', 'evolution'), L('/mi-carrera', 'career'), L('/help', 'support')]) : reply('unknown', [], []);
    case 'career': return reply('career', [], [L('/mi-carrera', 'career'), L('/retos', 'challenges')]);
    case 'evidence': return reply('evidence', [ctx.validated, ctx.learning, ctx.certificates], [L('/pasaporte', 'passport'), L('/mi-carrera', 'career')]);
    case 'scenarios': return reply('scenarios', [], [L('/detroid/conversaciones', 'conversations'), L('/detroid', 'prisma')]);
    case 'analytics': return reply(ctx.isLeader ? 'analytics_leader' : 'analytics_personal', [], ctx.isLeader ? [L('/impacto', 'impact'), L('/mi-evolucion', 'evolution')] : [L('/mi-evolucion', 'evolution')]);
    case 'navigation': return reply('navigation', [], [L('/mi-evolucion', 'evolution'), L('/mi-carrera', 'career'), L('/pasaporte', 'passport'), L('/retos', 'challenges'), L('/help', 'support')]);
    case 'greeting': return reply('greeting', [], [L('/mi-evolucion', 'evolution'), L('/mi-carrera', 'career')]);
  }
}
export function naraCareerEnabled(env: Record<string, string | undefined> = process.env) {
  return env.GARCILOGA_NARA_ENABLED === '1' && env.CODEZERO_NARA_CAREER === '1';
}
