/** F2.5 Voice of Customer: manual + configurable keyword rules. No AI required. */
export const FEEDBACK_KINDS = ['feedback','survey','comment','feature_request'] as const;
export const FEEDBACK_STATES = ['new','triaged','planned','in_progress','done','declined'] as const;
export type VoiceRule = { theme: string; keywords: string[]; active: boolean };
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function classify(text: string, rules: VoiceRule[]): {theme: string | null; matched: string[]} {
 const t = norm(text); let best: {theme: string; matched: string[]} | null = null;
 for (const r of rules) { if (!r.active) continue; const matched = r.keywords.filter(k => k && new RegExp('\\b' + norm(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)); if (matched.length && (!best || matched.length > best.matched.length)) best = {theme: r.theme, matched}; }
 return best ?? {theme: null, matched: []};
}
/** Priority = frequency x impact (1..5) x (1 + linked accounts), explained. */
export function prioritize(items: {theme: string | null; impact: number; account_id: string | null}[]) {
 const m = new Map<string, {count: number; impact: number; accounts: Set<string>}>();
 for (const i of items) { const k = i.theme ?? 'sin_clasificar'; const v = m.get(k) ?? {count: 0, impact: 0, accounts: new Set()}; v.count++; v.impact += i.impact; if (i.account_id) v.accounts.add(i.account_id); m.set(k, v); }
 return [...m].map(([theme, v]) => { const avgImpact = Math.round(v.impact / v.count * 10) / 10; return {theme, count: v.count, avgImpact, accounts: v.accounts.size, priority: Math.round(v.count * avgImpact * (1 + v.accounts.size) * 10) / 10}; }).sort((a, b) => b.priority - a.priority);
}
export function monthlyTrend(items: {theme: string | null; created_at: string}[]) {
 const m = new Map<string, number>(); items.forEach(i => { const k = (i.theme ?? 'sin_clasificar') + '|' + i.created_at.slice(0, 7); m.set(k, (m.get(k) ?? 0) + 1); });
 return [...m].map(([k, count]) => { const [theme, month] = k.split('|'); return {theme, month, count}; }).sort((a, b) => a.month.localeCompare(b.month));
}
