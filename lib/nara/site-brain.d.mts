export type SiteDocument = {url:string;title:string;text:string;hash?:string};
export type SiteMatch = {url:string;title:string;excerpt:string;score:number;coverage:number};
export type SiteAnswer = {
  status:'grounded_excerpt'|'insufficient_evidence';
  answer:string;sources:{url:string;title:string;score:number}[];
  engine:'garciloga-native-lexical-v1';generative:false;
};
export declare const SITE_ORIGIN:'https://garciloga.com';
export declare function siteUrl(raw:unknown,base?:string):string|null;
export declare function normalizeText(value:unknown):string;
export declare function terms(value:unknown):string[];
export declare function extractPage(html:unknown,url:string):SiteDocument|null;
export declare function extractInternalLinks(html:unknown,currentUrl:string):string[];
export declare function parseSitemap(xml:unknown):string[];
export declare function rankPages(pages:readonly SiteDocument[],question:string,limit?:number):SiteMatch[];
export declare function siteAnswer(pages:readonly SiteDocument[],question:string):SiteAnswer;
