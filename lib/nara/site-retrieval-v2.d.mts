import type {SiteDocument} from './site-brain.mjs';
export type LearnedSiteModel = {
  passages:Array<{
    url:string;title:string;excerpt:string;length:number;
    frequencies:Map<string,number>;titleTokens:Set<string>;
  }>;
  documents:number;vocabulary:number;averageLength:number;
  df?:Map<string,number>;
};
export declare function lexicalTokens(value:unknown):string[];
export declare function trainSiteCorpus(pages:readonly SiteDocument[]):LearnedSiteModel;
export declare function querySiteCorpus(model:LearnedSiteModel,question:string,limit?:number):Array<{
  url:string;title:string;excerpt:string;score:number;coverage:number;matched:number;
}>;
export declare function siteAnswerTrained(pages:readonly SiteDocument[],question:string):{
  status:'grounded_excerpt'|'insufficient_evidence';answer:string;
  sources:Array<{url:string;title:string;score:number}>;
  engine:'garciloga-native-statistical-v2';generative:false;
  learning:{passages:number;vocabulary:number};
};

export declare function evidenceConfidence(answer:{status:string;sources?:readonly {score?:number}[]}|null|undefined):{level:'none'|'low'|'moderate';basis:string};
