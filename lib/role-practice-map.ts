/**
 * Bloque 2 · AC-05/AC-06 · Laboratorios y simulaciones por puesto, reutilizando el contenido que ya
 * existe (sin duplicarlo). Es práctica calificada en servidor: complementa, nunca sustituye, la
 * evaluación por competencias con revisión humana (competencyProfile) y no decide contrataciones.
 */
import {ROLE_WORKFLOWS} from './career-role-workflows.ts';
import {TOOL_LABS} from './tool-labs.ts';
import {TOOL_LABS_ADVANCED} from './tool-labs-advanced.ts';
import {SIMULATOR_SCENARIOS} from './situation-simulator.ts';

export type PositionKey=keyof typeof ROLE_WORKFLOWS;
type P=PositionKey;
const SUPPORT:P[]=['tech_support_l1','tech_support_l2','tech_support_l3','customer_support'];
const ACCOUNTS:P[]=['account_manager','key_account_manager','customer_success'];

export const LAB_POSITIONS:Record<string,readonly P[]>={
 'spreadsheet-funnel':['onboarding','customer_success','account_manager','administrative_assistant','executive_assistant'],
 'crm-pipeline':['sdr_bdr','account_executive','account_manager','key_account_manager','pre_sales'],
 'helpdesk-triage':['tech_support_l1','tech_support_l2','customer_support'],
 'sql-cohort-retention':['customer_success','key_account_manager','developer'],
 'spreadsheet-mrr-movement':[...ACCOUNTS,'manager_team_lead','executive_assistant'],
 'survey-nps':['customer_success','customer_support','manager_team_lead'],
 'helpdesk-response-times':['tech_support_l2','tech_support_l3','customer_support','manager_team_lead'],
 'crm-weighted-forecast':['account_executive','key_account_manager','manager_team_lead'],
 'experiment-ab-test':['developer','project_manager','pre_sales'],
 'cs-health-score':[...ACCOUNTS,'onboarding'],
 'api-error-logs':['tech_support_l2','tech_support_l3','developer','onboarding','pre_sales'],
};
export const SIMULATION_POSITIONS:Record<string,readonly P[]>={
 'support-export':SUPPORT,
 'sdr-prospecting':['sdr_bdr','account_executive'],
 'lead-capacity':['manager_team_lead','project_manager','administrative_assistant'],
 'growth-experiment':['project_manager','pre_sales','executive_assistant'],
};

export type PracticeRow={activity_kind:string;activity_key:string;attempts:number;mastered:boolean};
export type PracticeItem={kind:'tool_lab'|'situation_sim';key:string;title:string;tool:string;href:string;attempts:number;mastered:boolean};

export function practiceForPosition(position:PositionKey|null,rows:readonly PracticeRow[]=[],simulations=true){
 if(!position)return {items:[] as PracticeItem[],practiced:0,mastered:0};
 const mine=new Map(rows.map(r=>[r.activity_kind+':'+r.activity_key,r]));
 const labs=[...TOOL_LABS,...TOOL_LABS_ADVANCED].filter(l=>LAB_POSITIONS[l.key]?.includes(position)).map(l=>{const r=mine.get('tool_lab:'+l.key);
  return {kind:'tool_lab' as const,key:l.key,title:l.title,tool:l.tool,href:'/tool-labs#lab-'+l.key,attempts:r?.attempts??0,mastered:r?.mastered??false};});
 const sims=simulations?SIMULATOR_SCENARIOS.filter(s=>SIMULATION_POSITIONS[s.key]?.includes(position)).map(s=>{const r=mine.get('situation_sim:'+s.key);
  return {kind:'situation_sim' as const,key:s.key,title:s.title,tool:s.role,href:'/simulator',attempts:r?.attempts??0,mastered:r?.mastered??false};}):[];
 const items=[...labs,...sims];
 return {items,practiced:items.filter(i=>i.attempts>0).length,mastered:items.filter(i=>i.mastered).length};
}
