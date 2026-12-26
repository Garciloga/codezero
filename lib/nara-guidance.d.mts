export type NaraFaq = {
  question: string;
  answer: string;
  category: string;
  keywords: string[];
};
export declare function normalizeNaraText(value: unknown): string;
export declare function rankNaraFaqs(faqs: readonly NaraFaq[], question: string, limit?: number): NaraFaq[];
