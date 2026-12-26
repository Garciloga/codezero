import type {SiteDocument} from './site-brain.mjs';
import type {SiteAnswer} from './site-retrieval-v2.mjs';
export declare function neuralSourceWeights(artifact:unknown,pages:readonly SiteDocument[],question:string):Record<string,number>;
export declare function guardedNeuralAnswer(artifact:unknown,pages:readonly SiteDocument[],question:string):{answer:SiteAnswer;accepted:boolean;reason:string};
