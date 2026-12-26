import { normalizeText, terms } from "./site-brain.mjs";

type Article = { id: string; title: string; body: string };

export function suggestService360Reply(articles: Article[], query: string) {
  const tokens = [...new Set(terms(query))];
  if (!tokens.length || query.length > 160) return null;

  const matches = articles.flatMap(({ id, title, body }) => {
    const titleTerms = new Set(normalizeText(title).split(" "));
    const titleHits = tokens.filter((word) => titleTerms.has(word)).length;
    return body.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).flatMap((excerpt) => {
      const textTerms = new Set(normalizeText(excerpt).split(" "));
      const bodyHits = tokens.filter((word) => textTerms.has(word)).length;
      const covered = tokens.filter((word) => titleTerms.has(word) || textTerms.has(word)).length;
      if (!bodyHits || covered < Math.max(Math.min(2, tokens.length), Math.ceil(tokens.length / 2))) return [];
      return [{ id, title, excerpt, score: covered * 4 + titleHits * 2 + bodyHits }];
    });
  }).sort((first, second) => second.score - first.score);
  const top = matches[0];
  if (!top || matches.some((match) => match.score === top.score && match.id !== top.id)) return null;
  return { title: top.title, excerpt: top.excerpt };
}
