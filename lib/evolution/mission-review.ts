import type {CollaborationSummary} from './cooperative-mission.ts';

export type MissionRecommendation='start'|'role-coverage'|'handoff'|'cross-role'|'reflect';
export type MissionReview={
 decisions:number;assignedRoles:number;participatingRoles:number;
 handoffs:number;crossRoleConsequences:number;
 recommendation:MissionRecommendation;
};

/** Descriptive coaching from fictional roles, NOT an employee score. */
export function cooperativeMissionReview(summary:CollaborationSummary):MissionReview{
 if(!summary||summary.guarantees?.simulated!==true||summary.guarantees.userIds!==false||
  summary.guarantees.reasons!==false||summary.guarantees.byFictionalRole!==true||
  !Array.isArray(summary.roles)||!Array.isArray(summary.crossRole)||
  !Array.isArray(summary.silentRoles)||
  summary.roles.length>30||
  !Number.isSafeInteger(summary.decisions)||summary.decisions<0||
  !Number.isSafeInteger(summary.handoffs)||summary.handoffs<0||summary.handoffs>summary.decisions||
  !summary.roles.every(r=>typeof r.role==='string'&&r.role.length>0&&r.role.length<=80&&Number.isSafeInteger(r.decisions)&&r.decisions>=0)||
  summary.roles.reduce((n,r)=>n+r.decisions,0)!==summary.decisions)
  throw new Error('INVALID_MISSION_REVIEW');
 const active=summary.roles.filter(r=>r.decisions>0).length;
 const recommendation:MissionRecommendation=
  summary.decisions===0?'start':
  summary.silentRoles.length>0?'role-coverage':
  summary.roles.length>1&&summary.handoffs===0?'handoff':
  summary.roles.length>1&&summary.decisions>1&&summary.crossRole.length===0?'cross-role':'reflect';
 return {decisions:summary.decisions,assignedRoles:summary.roles.length,
  participatingRoles:active,handoffs:summary.handoffs,
  crossRoleConsequences:summary.crossRole.length,recommendation};
}
