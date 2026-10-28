import type {ChapterRubricDefinition} from './chapter-rubric-types.ts';
/** Reviewed snapshots only. Proposal definitions stay in chapter-rubrics.ts,
 * outside the app import graph. Publication also requires the release manifest,
 * approved database binding and active versioned activity. No automatic promotion. */
export const APPROVED_CHAPTER_RUBRICS:readonly (ChapterRubricDefinition&{reviewStatus:'approved'})[]=Object.freeze([]);
