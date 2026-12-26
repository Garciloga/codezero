import {createHash} from 'node:crypto';
import artifact from './models/ranker-v1.json' with {type:'json'};
import {validNetwork} from './neural-network.mjs';
import {guardedNeuralAnswer} from './neural-ranker.mjs';

export const NEURAL_MODEL_ID=artifact.id;
export const NEURAL_WEIGHTS_HASH=artifact.weightsHash;
export function neuralModelIntact(){
  return validNetwork(artifact.model)&&createHash('sha256').update(JSON.stringify(artifact.model.weights)).digest('hex')===artifact.weightsHash;
}
export function neuralEnabled(env=process.env){
  return env.GARCILOGA_NARA_SITE_BRAIN_ENABLED==='1'&&env.GARCILOGA_NARA_NEURAL_RERANKER_ENABLED==='1'&&
    // This locally evaluated artifact has no production approval/live-site audit.
    (env.VERCEL_ENV!=='production'||(artifact.restrictions.productionApproved===true&&artifact.provenance.liveWebsiteVerified===true))&&
    neuralModelIntact();
}
export const runNeuralRetrieval=(pages,question)=>guardedNeuralAnswer(neuralModelIntact()?artifact:null,pages,question);
