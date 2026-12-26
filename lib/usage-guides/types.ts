/**
 * Public, product-usage guides. They exist so Nara Conocimiento (which only
 * indexes public garciloga.com pages listed in the sitemap) can answer basic
 * "¿cómo hago…?" questions. Keep wording generic: each company configures its
 * own policies, so never promise balances, approvers or deadlines here.
 *
 * Rules for every guide (see AGENTS.md):
 *  - Steps, buttons and messages come from the real screen code under app/.
 *  - 4–6 questions phrased like a user would ask them, each answer short and
 *    self-sufficient.
 *  - No private data, tenant data or features that are not implemented.
 */
export type UsageGuideAudience='empleado'|'aprendizaje'|'lider'|'administrador'|'carreras';
export type UsageGuide={slug:string;audience:UsageGuideAudience;title:string;summary:string;keywords:string[];
 faqs:{q:string;a:string}[];
 sections:{heading:string;steps?:string[];paragraphs?:string[]}[]};
