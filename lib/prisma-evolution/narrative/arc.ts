/** Chronological arc of playable seasons; world state carries across season boundaries. */
import type {AuthoredChapter} from './types.ts';
import {SEASON_01} from './season-01.ts';
import {SEASON_02} from './season-02.ts';
import {SEASON_03} from './season-03.ts';
import {SEASON_04} from './season-04.ts';
import {SEASON_05} from './season-05.ts';
import {SEASON_06} from './season-06.ts';
import {SEASON_07} from './season-07.ts';
import {SEASON_08} from './season-08.ts';
import {SEASON_09} from './season-09.ts';
import {SEASON_10} from './season-10.ts';
import {SEASON_11} from './season-11.ts';
import {SEASON_12} from './season-12.ts';

export const PRISMA_ARC: readonly AuthoredChapter[] = Object.freeze([...SEASON_01, ...SEASON_02, ...SEASON_03, ...SEASON_04, ...SEASON_05, ...SEASON_06, ...SEASON_07, ...SEASON_08, ...SEASON_09, ...SEASON_10, ...SEASON_11, ...SEASON_12]);
