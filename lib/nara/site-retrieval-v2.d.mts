import type {SiteDocument} from './site-brain.mjs';
export type LearnedSiteModel = {
  passages:Array<{
    url:string;title:string;excerpt:string;length:number;
    frequencies:Map<string,number>;titleTokens:Set<string>;
  }>;
  documents:number;vocabulary:number;averageLength:number;
  df?:Map<string,number>;
  pageLines?:Map<string,{title:string;lines:string[]}>;
};
export declare const PRICE_INTENT:RegExp;
/** DRAFT Spanish wording, pending the owner's approval of the exact text. */
export declare const NO_PUBLISHED_PRICE:string;
export declare function asksForPrice(question:unknown):boolean;
export declare function statesPrice(text:unknown):boolean;
export declare function preferredPublicSource(question:unknown):string|null;
export declare function lexicalTokens(value:unknown):string[];
/** Question terms plus their closed synonym list, for the index search. */
export declare function searchTerms(value:unknown):string[];
export declare function trainSiteCorpus(pages:readonly SiteDocument[]):LearnedSiteModel;
export declare function querySiteCorpus(model:LearnedSiteModel,question:string,limit?:number):Array<{
  url:string;title:string;excerpt:string;score:number;coverage:number;matched:number;
  priced:boolean;unknownTerms:number;
}>;
export type SiteAnswerSegment={text:string;url:string;title:string};
export type SiteAnswer={
  status:'grounded_excerpt'|'insufficient_evidence';answer:string;
  sources:Array<{url:string;title:string;score:number}>;
  engine:'garciloga-native-statistical-v2';generative:false;
  learning:{passages:number;vocabulary:number};
  /** How the verbatim text was assembled. Absent on abstentions. */
  answerMode?:'single'|'list'|'steps'|'multi_entity'|'no_published_price';
  /** Verbatim pieces of a multi-passage answer, each with its own source. */
  segments?:SiteAnswerSegment[];
  /** Fixed notice shown before the cited context (no-published-price mode). */
  notice?:string;
  asked?:{price:boolean;list:boolean;listCount:number|null};
  unknownTerms?:number;
};
export declare function siteAnswerTrained(pages:readonly SiteDocument[],question:string):SiteAnswer;

export declare function evidenceConfidence(answer:{
  status:string;answer?:string;sources?:readonly {score?:number}[];
  answerMode?:string;asked?:{price:boolean;list:boolean;listCount:number|null};unknownTerms?:number;
}|null|undefined):{level:'none'|'low'|'moderate';basis:string};
