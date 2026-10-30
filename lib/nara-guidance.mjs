// Nara 0.1: deterministic matching against published, non-tenant FAQs only.
// This module never generates an answer or sends questions to an external AI provider.
const STOP_WORDS = new Set([
  "como","cual","cuales","cuando","donde","para","por","porque","con","una","unos","unas",
  "que","del","las","los","este","esta","esto","estos","estas","tengo","tiene","puedo",
  "puede","necesito","quiero","hacer","ayuda","favor","sobre","desde","entre","pero",
  "estoy","son","fue","mis","muy","sin","hay","mas","me","no","se","es","mi","el","la",
  "de","en","un","al","a","y","o","e","consulta","consultas","ticket","tickets","soporte","caso","casos"
]);
export function normalizeNaraText(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function containsTerm(haystack, term) {
  // Whole-word matching avoids false positives such as "plan" in "plantilla".
  const singular = word => word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word;
  return haystack.split(/[^a-z0-9]+/g).some(word =>
    word === term || singular(word) === singular(term));
}
function termsOf(value) {
  return [...new Set(normalizeNaraText(value).split(/[^a-z0-9]+/g)
    .filter(word => word.length >= 3 && !STOP_WORDS.has(word)))];
}
export function rankNaraFaqs(faqs, question, limit = 3) {
  if (!Array.isArray(faqs) || typeof question !== "string" || question.length > 300) return [];
  const terms = termsOf(question);
  if (terms.length === 0) return [];
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 5) : 3;
  return faqs.filter(item => typeof item?.question === "string" && typeof item?.answer === "string")
    .map(item => {
      const title = normalizeNaraText(item.question);
      const category = normalizeNaraText(item.category);
      const keywords = normalizeNaraText(Array.isArray(item.keywords) ? item.keywords.join(" ") : "");
      const answer = normalizeNaraText(item.answer);
      const strongMatches = terms.filter(term =>
        containsTerm(title, term) || containsTerm(keywords, term)).length;
      const score = terms.reduce((total, term) => total
        + (containsTerm(title, term) ? 6 : 0)
        + (containsTerm(keywords, term) ? 4 : 0)
        + (containsTerm(category, term) ? 2 : 0)
        + (containsTerm(answer, term) ? 1 : 0), 0);
      return { item, score, strongMatches };
    })
    // An answer-body or generic category match alone is not sufficient evidence.
    .filter(({ score, strongMatches }) => strongMatches > 0 && score >= 4)
    .sort((a, b) => b.score - a.score || a.item.question.localeCompare(b.item.question))
    .slice(0, safeLimit)
    .map(({ item }) => item);
}
