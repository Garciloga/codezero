// Select only the user-approved details before preparing a human-support draft.
// This is a local pure function: no network calls, backend writes, or implicit sharing.
export function createNaraSharedSummary(summary,excludedIndexes=[]) {
  if(!summary || typeof summary!=='object' || typeof summary.question!=='string' ||
    !summary.question.trim() || summary.question.length>280 ||
    !Array.isArray(summary.details) || summary.details.length>3 ||
    summary.details.some(x=>typeof x!=='string'||!x.trim()||x.length>280) ||
    !Array.isArray(excludedIndexes) ||
    excludedIndexes.some(index=>!Number.isSafeInteger(index)||index<0||index>=summary.details.length))
    return null;
  const omitted=new Set(excludedIndexes);
  return Object.freeze({
    question:summary.question,
    details:Object.freeze(summary.details.filter((_,index)=>!omitted.has(index))),
    routing:summary.routing??null
  });
}
