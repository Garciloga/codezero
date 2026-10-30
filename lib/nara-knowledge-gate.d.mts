export type NaraKnowledgeCandidate = {
  slug: string; question: string; answer: string; category: string; keywords?: readonly string[];
};
export declare function isNaraApprovedFaq(item: unknown): boolean;
export declare function filterNaraApprovedFaqs<T extends NaraKnowledgeCandidate>(faqs: readonly T[] | null | undefined): T[];
export declare function naraApprovedSlugList(): string[];
