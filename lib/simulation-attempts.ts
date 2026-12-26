/** AC-04: calificación en servidor de una partida del simulador para el contrato activity_attempts. */
import {applyChoice,simulatorScenario,startSimulation,summarizeSimulation,SIMULATOR_SCENARIOS,SIMULATOR_VERSION,type SimulatorScenario,type SimulatorState} from './situation-simulator.ts';

/**
 * Replays untrusted choices through the pure engine, so out-of-range or extra choices are rejected
 * and the score is recomputed here. A step counts as correct only when the best option was chosen.
 */
export function gradeSimulation(key:unknown,choices:unknown,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS){
 if(typeof key!=='string')return null;
 const scenario=simulatorScenario(key,scenarios);
 if(!scenario||!Array.isArray(choices)||choices.length!==scenario.steps.length)return null;
 let state:SimulatorState;
 try{state=choices.reduce((s:SimulatorState,c)=>applyChoice(s,c as number,scenarios),startSimulation(key,scenarios));}catch{return null;}
 const summary=summarizeSimulation(state,scenarios);
 const results=scenario.steps.map((step,i)=>step.options[state.choices[i]].quality===Math.max(...step.options.map(o=>o.quality)));
 return {key,version:SIMULATOR_VERSION,answers:state.choices,results,correct:results.filter(Boolean).length,total:results.length,score:summary.score,critical:summary.critical,band:summary.band};
}
