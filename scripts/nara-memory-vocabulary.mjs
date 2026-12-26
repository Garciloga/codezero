// Offline, reviewable vocabulary. Never extend this list from user input.
import {writeFile} from 'node:fs/promises';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {normalizeText} from '../lib/nara/site-brain.mjs';
const words=[...new Set(usageGuides.flatMap(g=>normalizeText(usageGuideText(g)).split(' ')))]
  .filter(w=>/^[a-z]{2,}$/.test(w)).sort();
await writeFile(new URL('../lib/nara/memory-vocabulary.mjs',import.meta.url),
  '// Generated offline from reviewed usage guides by scripts/nara-memory-vocabulary.mjs.\n'+
  '// Privacy allowlist, not a learned lexicon. Changes require code review.\n'+
  'export const MEMORY_PUBLIC_WORDS='+JSON.stringify(words)+';\n');
