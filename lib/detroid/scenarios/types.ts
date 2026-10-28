import type {Scenario} from '../engine.ts';
import type {CompetencyKey} from '../../competency-matrix.ts';

/** Editor-only dossier. Never send this object or unvisited nodes to an active learner. */
export type ChapterEditorial = {
  chapterNumber: number;
  stageId: string;
  title: string;
  locale: 'es';
  missingLocales: readonly ('en'|'pt'|'fr')[];
  role: {positionKey: string; title: string; competencyKeys: readonly CompetencyKey[]};
  company: {name: string; sector: string; fictional: true; operatingConstraints: readonly string[]};
  context: string;
  problem: string;
  actors: readonly {name: string; objective: string; constraint: string}[];
  information: {knownAtStart: readonly string[]; uncertainAtStart: readonly string[]};
  /** Every nonterminal node is a choice moment; these notes are withheld during play. */
  decisionNotes: readonly {
    nodeId: string;
    primary: boolean;
    competingInterests: string;
    tradeoffs: string;
    delayedRisk: string;
  }[];
  terminalNotes: readonly {nodeId: string; outcome: string; review: string}[];
  humanReview: {artifact: string; questions: readonly string[]; limitations: string};
};
/** Authoring contract only. No automatic competencies, levels or certifications. */
export type AuthoredChapter = {scenario: Scenario; editorial: ChapterEditorial};
