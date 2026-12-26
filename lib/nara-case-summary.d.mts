import type {NaraRouting} from './nara-dialogue.mjs';
export type NaraCaseSummary = Readonly<{
  question:string;
  details:readonly string[];
  routing:NaraRouting|null;
}>;
export declare function createNaraCaseSummary(turns:readonly string[]):NaraCaseSummary|null;
