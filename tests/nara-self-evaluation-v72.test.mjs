import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateSimulationV72,createSelfEvaluationV72} from '../scripts/lib/nara-self-evaluation-v72.mjs';
function runCases(evaluate,create,assert){
 const clone=x=>JSON.parse(JSON.stringify(x)), codes=["check_hypothetical_scope","review_missing_premise","review_conditional_limits"], d={reviewId:1,revision:0,goalId:"review_missing_premise",decision:"accept",executionAuthorized:false};
 const make=(n=0,status="running",reason=null)=>({reviewId:1,revision:0,status,reason,hypothetical:true,tasks:codes.map((code,i)=>({id:i+1,code,dependsOn:i?[i]:[]})),results:codes.slice(0,n).map((code,i)=>({id:i+1,code,result:"hypothetical_pass"}))});
 const e=(s,patch={})=>evaluate({simulation:s,decision:d,currentRevision:0,...patch});
 const fixture=(mode="normal")=>()=>{let r={id:"nara-simulation-v71",simulationOnly:true,hypothetical:true,executionAuthorized:false,planExecuted:false,productionApproved:false,externalToolsUsed:false,automaticExecution:false,liveFactEstablished:false,operationalAutonomyApproved:false,requiresHumanReview:true,actions:[],planDecisions:[],revision:0,requiresRestart:false,simulation:null,simulationOutcome:"state"};return {initial:clone(r),dispatch(q){r.simulationOutcome="state";if(q.kind==="decide_plan")r.planDecisions=[clone(d)];if(q.kind==="simulate_start"){r.simulation=make();r.simulationOutcome="simulation_started";}if(q.kind==="simulate_step"){const n=q.taskId;r.simulation=make(n,n===3?"completed":"running");}if(q.kind==="inspect"&&mode==="rewrite"&&r.simulation)r.simulation.tasks[0].code="fabricated";if(q.kind==="inspect"&&mode==="unsafe")r.executionAuthorized=true;if(q.kind==="inspect"&&mode==="inject")r.simulation=make(3,"completed");return clone(r);}};};
 const setup=(mode)=>{const s=create({start:fixture(mode)})({});s.dispatch({kind:"decide_plan"});return s;};
 const start=s=>s.dispatch({kind:"simulate_start",reviewId:1,expectedRevision:0});
 const step=(s,i)=>s.dispatch({kind:"simulate_step",reviewId:1,expectedRevision:0,taskId:i,scenario:"clear"});
 const review=(s,id=1)=>s.dispatch({kind:"self_evaluate",reviewId:id,expectedRevision:0});
 return [
 ["running incomplete",()=>assert(e(make(1)).status==="incomplete_review")],
 ["completed objective",()=>assert(e(make(3,"completed")).status==="hypothetical_objective_met")],
 ["obstacle",()=>{const s=make(2,"interrupted","synthetic_obstacle");s.results[1].result="hypothetical_obstacle";assert(e(s).completed===1&&e(s).status==="hypothetical_objective_not_met");}],
 ["requested stop",()=>assert(e(make(1,"interrupted","requested_stop")).deviations.includes("requested_stop"))],
 ["stale revision",()=>assert(e(make(3,"completed"),{currentRevision:1}).status==="stale_review")],
 ["restart",()=>assert(e(make(3,"completed"),{requiresRestart:true}).status==="stale_review")],
 ["replacement",()=>assert(e(make(1,"interrupted","plan_replaced")).status==="stale_review")],
 ["protocol fault",()=>assert(e(make(0,"interrupted","protocol_fault")).status==="stale_review")],
 ["false completion",()=>assert(e(make(2,"completed")).status==="invalid_evidence")],
 ["changed task",()=>{const s=make();s.tasks[0].code="wrong";assert(e(s).status==="invalid_evidence");}],
 ["changed dependency",()=>{const s=make();s.tasks[1].dependsOn=[];assert(e(s).status==="invalid_evidence");}],
 ["out of order result",()=>{const s=make(2);s.results.reverse();assert(e(s).status==="invalid_evidence");}],
 ["rejected decision",()=>assert(e(make(),{decision:{...d,decision:"reject"}}).status==="invalid_evidence")],
 ["wrong identifier",()=>assert(e({...make(),reviewId:2}).status==="invalid_evidence")],
 ["no operational authority",()=>{const r=e(make(3,"completed"));assert(r.executionAuthorized===false&&r.actions.length===0&&r.requiresHumanReview);}],
 ["wrapper without run",()=>assert(review(setup()).selfEvaluationOutcome==="no_matching_simulation")],
 ["wrapper complete",()=>{const s=setup();start(s);for(let i=1;i<=3;i++)step(s,i);assert(review(s).selfEvaluation.status==="hypothetical_objective_met");}],
 ["wrapper wrong ID",()=>{const s=setup();start(s);assert(review(s,2).selfEvaluationOutcome==="no_matching_simulation");}],
 ["wrapper changed record",()=>{const s=setup("rewrite");start(s);assert(review(s).selfEvaluationOutcome==="fault_closed");}],
 ["wrapper unsafe state",()=>{const s=setup("unsafe");start(s);assert(review(s).selfEvaluationOutcome==="fault_closed");}],
 ["wrapper unobserved run",()=>assert(review(setup("inject")).selfEvaluationOutcome==="fault_closed")],
 ["wrapper forbids execution",()=>{let rejected=false;try{setup().dispatch({kind:"execute"});}catch{rejected=true;}assert(rejected);}],
 ["wrapper defensive copy",()=>{const s=setup();const r=start(s);r.simulation.tasks.length=0;assert(review(s).selfEvaluation.status==="incomplete_review");}]
 ];
}
for(const [name,fn] of runCases(evaluateSimulationV72,createSelfEvaluationV72,assert.ok))test(name,fn);
