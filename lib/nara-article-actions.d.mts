import type {NaraFaq} from './nara-guidance.mjs';
export type NaraVerifiedArticleAction=Readonly<{href:'/help/tickets';label:string}>;
export declare function getNaraVerifiedArticleAction(faq:NaraFaq|null|undefined):NaraVerifiedArticleAction|null;
