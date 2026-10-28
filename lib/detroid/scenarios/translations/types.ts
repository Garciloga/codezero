import type {Scenario} from '../../engine.ts';

/** Candidate translation pack in the shape presentation-server.ts already consumes:
 * `titles` by node id and `choices` by `${node}.${choice}`. Server-only: shipping a pack
 * to a client reveals scenes the participant has not reached. Status `draft_needs_review`
 * means no human linguist or editor has approved it; it must not be served as final.
 */
export type DetroidTranslationLocale = 'en'|'pt'|'fr';
export type DetroidTranslationPack = Readonly<{
  scenario: string;
  version: number;
  locale: DetroidTranslationLocale;
  status: 'draft_needs_review';
  titles: Readonly<Record<string,string>>;
  choices: Readonly<Record<string,string>>;
}>;

/** Returns missing and orphan keys; an empty result means the pack covers the scenario exactly. */
export function translationGaps(scenario: Scenario, pack: DetroidTranslationPack) {
  const titles=new Set(scenario.nodes.map(n=>n.id));
  const choices=new Set(scenario.nodes.flatMap(n=>n.choices.map(c=>`${n.id}.${c.id}`)));
  const missing=[...[...titles].filter(k=>!pack.titles[k]?.trim()),...[...choices].filter(k=>!pack.choices[k]?.trim())];
  const orphan=[...Object.keys(pack.titles).filter(k=>!titles.has(k)),...Object.keys(pack.choices).filter(k=>!choices.has(k))];
  const versionMismatch=pack.scenario!==scenario.id||pack.version!==scenario.version;
  return {missing,orphan,versionMismatch};
}
