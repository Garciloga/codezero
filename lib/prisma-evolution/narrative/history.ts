/**
 * Version registry. Every chapter version that ever reached a participant stays
 * here so stored attempts replay against the exact content they were played on.
 * New attempts always start on the arc's current version; retired versions only replay.
 */
import type {AuthoredChapter,Carry} from './types.ts';
import {PRISMA_ARC} from './arc.ts';
import {S04_C2} from './season-04.ts';

/** Rebuild a prior version from the current one by restoring specific carries; fingerprints prove exactness. */
function withCarries(ch: AuthoredChapter, version: number, carries: Readonly<Record<string, Carry>>): AuthoredChapter {
  return Object.freeze({...ch, contentVersion: version, status: 'retired' as const,
    nodes: ch.nodes.map(n => ({...n, choices: n.choices.map(c => Object.hasOwn(carries, n.id + ':' + c.id) ? {...c, carry: carries[n.id + ':' + c.id]} : c)}))});
}

const T = (es: string) => ({'es-MX': es});

/** pe-s04-c2 v1: honest testimony / fair sanction did not clear the cover story (fixed in v2). */
export const S04_C2_V1 = withCarries(S04_C2, 1, {
  'consequence:testify-honestly': {clearFlags:['audit_finding_severe'], flags:['audit_finding_moderate'], relations:{tomas:-1}, lesson:T('Asumir tu parte reduce el daño aunque no lo borre.')},
  'consequence:fair-sanction': {clearFlags:['audit_finding_severe'], flags:['audit_finding_moderate','just_culture']},
});

export const RETIRED_VERSIONS: readonly AuthoredChapter[] = Object.freeze([S04_C2_V1]);

/** Fingerprints of retired versions; never edited once listed. */
export const RETIRED_LOCK: readonly Readonly<{key: string; version: number; fingerprint: string}>[] = Object.freeze([
  {key:'pe-s04-c2', version:1, fingerprint:'4be743d5'},
]);

export type ChapterResolver = (index: number, key: string, version: number) => AuthoredChapter|null;

export function versionResolver(arc: readonly AuthoredChapter[] = PRISMA_ARC, retired: readonly AuthoredChapter[] = RETIRED_VERSIONS): ChapterResolver {
  const byKey = new Map<string, AuthoredChapter>();
  for (const ch of [...arc, ...retired]) {
    const id = ch.key + '@' + ch.contentVersion;
    if (byKey.has(id)) throw new Error('DUPLICATE_CHAPTER_VERSION:' + id);
    byKey.set(id, ch);
  }
  return (index, key, version) => (arc[index]?.key === key ? byKey.get(key + '@' + version) ?? null : null);
}
