export type NaraRouting = Readonly<{
  category: 'cuenta'|'aprendizaje'|'facturacion'|'tutor_ia'|'certificado'|'privacidad'|'tecnico'|'otro';
  affectedModule: string;
  label: string;
}>;
export type NaraArticle = {question:string;answer:string;category:string;keywords:string[]};
export type NaraConversationTurn = {
  response: string;
  question: string;
  articles: NaraArticle[];
  routing: NaraRouting | null;
  complete: boolean;
};
export declare const NARA_MAX_TURNS: number;
export declare function isNaraTicketStatusQuestion(value:unknown):boolean;
export declare function naraDiagnosticPrompt(routing: NaraRouting | null, stage: number): string;
export declare function inferNaraRouting(turns: readonly string[]): NaraRouting | null;
export declare function naraNewFollowupArticles(turns: readonly string[], faqs: readonly NaraArticle[]): NaraArticle[];
export declare function getNaraConversationTurn(turns: readonly string[], faqs?: readonly NaraArticle[]): NaraConversationTurn | null;
