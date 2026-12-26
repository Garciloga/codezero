import {SIMULATOR_SCENARIOS} from './situation-simulator.ts';
export type SimulationHistory={available:boolean;items:{id:string;key:string;correct:number;total:number;at:string;version:string}[]};
/** Last twenty rows, not a lifetime total; never expose another person's answers or identifiers. */
export function simulationHistory(rows:readonly {id:string;user_id:string;activity_key:string;activity_kind:string;content_version:string;correct:number;total:number;created_at:string}[],viewer:string):SimulationHistory{
 const keys=new Set(SIMULATOR_SCENARIOS.map(s=>s.key));
 return {available:true,items:rows.filter(r=>r.user_id===viewer&&r.activity_kind==='situation_sim'&&keys.has(r.activity_key)&&Number.isInteger(r.correct)&&Number.isInteger(r.total)&&r.total>0&&r.correct>=0&&r.correct<=r.total&&Number.isFinite(Date.parse(r.created_at))).slice(0,20).map(r=>({id:r.id,key:r.activity_key,correct:r.correct,total:r.total,at:r.created_at,version:r.content_version}))};
}
