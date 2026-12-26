import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulationV71} from '../scripts/lib/nara-simulation-v71.mjs';
function fixture({mode="normal"}={}) {
 const clone=x=>JSON.parse(JSON.stringify(x));
 const plan={goalId:"review_missing_premise",ticket:1,revision:0,tasks:["check_hypothetical_scope","review_missing_premise","review_conditional_limits"].map((code,i)=>({id:i+1,code,dependsOn:i?[i]:[],priority:i+1,status:"proposed_for_human_review",executionAuthorized:false})),requirements:["current_accepted_review_goal","human_review","offline_hypothetical_scope"],feasibility:"structural_only_not_operational",executionAuthorized:false,requiresHumanReview:true};
 const ticket={reviewId:1,planId:1,goalId:plan.goalId,goalTicket:1,revision:0,options:["accept","reject"],executionAuthorized:false};
 let r={id:"nara-plan-decision-v70",hypothetical:true,requiresHumanReview:true,decisionOnly:true,productionApproved:false,liveFactEstablished:false,executionAuthorized:false,planExecuted:false,automaticExecution:false,externalToolsUsed:false,operationalAutonomyApproved:false,actions:[],planDecisions:[],revision:0,requiresRestart:false,status:"awaiting_hypothesis",evaluation:null,reviewTicket:null};
 return {plan,ticket,start:()=>({initial:clone(r),dispatch(q){r={...r,evaluation:null,decisionOutcome:"state",evaluationOutcome:null};if(q.kind==="plan")r={...r,evaluationOutcome:"candidate_available",evaluation:{planId:1,candidate:clone(plan)}};if(q.kind==="evaluate")r={...r,decisionOutcome:"awaiting_plan_decision",reviewTicket:clone(ticket)};if(q.kind==="decide_plan"){r={...r,reviewTicket:null,decisionOutcome:q.decision==="accept"?"accepted_for_simulated_review_only":"plan_rejected",planDecisions:[{...ticket,decision:q.decision,reason:q.reason,executionAuthorized:false}]};}if(q.kind==="hypothesis")r.revision++;if(q.kind==="cancel")r.requiresRestart=true;if(q.kind==="inspect"&&mode==="unsafe")r.executionAuthorized=true;return clone(r);}})};
}
function scenarios(create,fixture,check) {
 const open=(mode)=>{const f=fixture({mode});return {s:create({start:f.start})({}),f};};
 const approve=(s,f,d="accept")=>{s.dispatch({kind:"plan",ticket:1,expectedRevision:0,maxTasks:3});s.dispatch({kind:"evaluate",planId:1,candidate:f.plan});return s.dispatch({kind:"decide_plan",reviewId:1,expectedRevision:0,decision:d,reason:d==="accept"?"structure_and_scope_reviewed":"insufficient_evidence"});};
 const cmd=(s,kind,extra={})=>s.dispatch({kind:"simulate_"+kind,reviewId:1,expectedRevision:0,...extra});
 const step=(s,taskId,scenario="clear")=>cmd(s,"step",{taskId,scenario});
 return [
 ["no acceptance",()=>{const {s}=open();check(cmd(s,"start").simulationOutcome==="no_current_accepted_plan");}],
 ["rejected decision",()=>{const {s,f}=open();approve(s,f,"reject");check(cmd(s,"start").simulationOutcome==="no_current_accepted_plan");}],
 ["three ordered tasks",()=>{const {s,f}=open();approve(s,f);check(cmd(s,"start").simulationOutcome==="simulation_started");step(s,1);step(s,2);const r=step(s,3);check(r.simulation.status==="completed"&&r.simulation.results.length===3&&r.actions.length===0&&r.executionAuthorized===false&&r.planExecuted===false);}],
 ["dependency hold",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(step(s,2).simulationOutcome==="dependency_hold");}],
 ["duplicate step",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");step(s,1);check(step(s,1).simulationOutcome==="dependency_hold");}],
 ["synthetic obstacle",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(step(s,1,"obstacle").simulation.reason==="synthetic_obstacle");check(step(s,2).simulationOutcome==="simulation_not_running");}],
 ["explicit stop",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(cmd(s,"stop").simulation.status==="interrupted");}],
 ["revision invalidation",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(s.dispatch({kind:"hypothesis",expectedRevision:0,key:"x",value:true}).simulation.status==="interrupted");}],
 ["cancel invalidation",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(s.dispatch({kind:"cancel",expectedRevision:0}).simulation.status==="interrupted");}],
 ["replacement",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(s.dispatch({kind:"plan",ticket:1,expectedRevision:0,maxTasks:3}).simulation.reason==="plan_replaced");}],
 ["wrong review ID",()=>{const {s,f}=open();approve(s,f);check(cmd(s,"start",{reviewId:2}).simulationOutcome==="no_current_accepted_plan");}],
 ["wrong revision",()=>{const {s,f}=open();approve(s,f);check(cmd(s,"start",{expectedRevision:1}).simulationOutcome==="no_current_accepted_plan");}],
 ["duplicate start",()=>{const {s,f}=open();approve(s,f);cmd(s,"start");check(cmd(s,"start").simulationOutcome==="simulation_already_used");}],
 ["unsafe lower layer",()=>{const {s,f}=open("unsafe");approve(s,f);check(cmd(s,"start").simulationOutcome==="fault_closed");}],
 ["defensive copies",()=>{const {s,f}=open();approve(s,f);const r=cmd(s,"start");r.simulation.tasks.length=0;check(step(s,1).simulation.tasks.length===3);}],
 ["real execution forbidden",()=>{const {s}=open();let rejected=false;try{s.dispatch({kind:"execute"});}catch{rejected=true;}check(rejected);}],
 ["invalid scenario forbidden",()=>{const {s}=open();let rejected=false;try{step(s,1,"real");}catch{rejected=true;}check(rejected);}]
 ];
}
for(const [name,fn] of scenarios(createSimulationV71,fixture,assert.ok))test(name,fn);
