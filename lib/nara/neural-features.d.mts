import type {SiteDocument} from './site-brain.mjs';
export declare const FEATURE_NAMES:readonly string[];
export declare function allowedNeuralPage(page:unknown):boolean;
export declare function pairFeatures(question:string,page:SiteDocument):number[];
