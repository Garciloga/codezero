import {applyChoice,startSimulation,type SimulatorScenario,type SimulatorState} from './situation-simulator.ts';
/** Rebuild from the original state so rewinding cannot keep points from a discarded choice. */
export function rewindSimulation(state:SimulatorState,beforeStep:number,scenarios:SimulatorScenario[]):SimulatorState{
  if(!Number.isInteger(beforeStep)||beforeStep<0||beforeStep>=state.choices.length)throw new Error('INVALID_REWIND');
  return state.choices.slice(0,beforeStep).reduce((current,choice)=>applyChoice(current,choice,scenarios),startSimulation(state.scenario,scenarios));
}
