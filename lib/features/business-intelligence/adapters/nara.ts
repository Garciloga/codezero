/** Nara Operational Intelligence — decoupled port. Disabled by default; no data leaves the platform.
 * Any provider must be registered by a reviewed integration, may only return SUGGESTIONS, and the
 * modules never execute a suggestion automatically. */
export type NaraTask = 'quality.analyze' | 'health.followup' | 'report.prepare' | 'patterns.identify' | 'procedures.lookup' | 'improvement.recommend' | 'indicator.explain' | 'competency.suggest';
export type NaraSuggestion = { task: NaraTask; text: string; requiresHumanApproval: true; source: string };
export interface NaraIntelligencePort {
 readonly enabled: boolean;
 suggest(input: {organizationId: string; task: NaraTask; redactedContext: Record<string, string | number>}): Promise<NaraSuggestion[]>;
}
export const disabledNara: NaraIntelligencePort = Object.freeze({enabled: false, async suggest() { return []; }});
let port: NaraIntelligencePort = disabledNara;
export function registerNaraPort(p: NaraIntelligencePort, authorization: {approvedBy: string; externalTransfer: boolean}) {
 if (!authorization.approvedBy || authorization.externalTransfer) throw Error('NARA_NOT_AUTHORIZED');
 port = p;
}
export const naraPort = () => port;
