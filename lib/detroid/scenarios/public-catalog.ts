/**
 * Lightweight, safe-to-render catalogue. This module must not import the
 * authored scenarios, the all-scenarios registry, or editor-only dossiers.
 *
 * A chapter being listed here NEVER grants access to an attempt.
 * The integration layer must enforce permissions and feature gating.
 */
import {DETROID_STAGES} from '../campaign.ts';

export type DetroidPublicChapter = Readonly<{
  chapterNumber: number;
  stageId: string;
  stageTitle: string;
  title: string;
  locale: 'es';
  availability: 'sandbox' | 'unreleased';
}>;

/**
 * Editorial outline only: no scenario ID, version, nodes, choices, metrics,
 * company data, competency claim, decisions, or secret scoring content.
 */
export const DETROID_PUBLIC_CHAPTER_CATALOG: readonly DetroidPublicChapter[] =
  DETROID_STAGES.flatMap((stage, stageIndex) =>
    stage.chapters.map((title, chapterIndex) => {
      const chapterNumber = stageIndex * 3 + chapterIndex + 1;
      return {
        chapterNumber,
        stageId: stage.id,
        stageTitle: stage.title,
        title,
        locale: 'es' as const,
        availability: chapterNumber === 1 ? 'sandbox' as const : 'unreleased' as const,
      };
    }),
  );
