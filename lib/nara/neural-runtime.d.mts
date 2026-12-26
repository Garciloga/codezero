import type {SiteDocument} from './site-brain.mjs';
import type {SiteAnswer} from './site-retrieval-v2.mjs';
export declare const NEURAL_MODEL_ID:string;
export declare const NEURAL_WEIGHTS_HASH:string;
export declare function neuralModelIntact():boolean;
export declare function neuralEnabled(env?:Record<string,string|undefined>):boolean;
export declare function runNeuralRetrieval(pages:readonly SiteDocument[],question:string):{answer:SiteAnswer;accepted:boolean;reason:string};
