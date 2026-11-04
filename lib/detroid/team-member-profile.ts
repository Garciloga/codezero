import {individualAnalytics,monthsBack,type CatalogItem,type MemberInput} from './prisma-analytics.ts';
import {competencyEvolution} from './competency-evolution.ts';

/** Pure, evidence-only view. The caller MUST authorize the person in the active leader scope.
 * Employee-owned simulation commands are intentionally not accepted as input.
 */
export function teamMemberProfile(input:{
 organizationId:string;viewerId:string;member:MemberInput;catalog:CatalogItem[];
 now?:Date;
}){
 const {organizationId,viewerId,member,catalog}=input;
 if(viewerId===member.userId||!organizationId||
    member.evidence.some(e=>e.user_id!==member.userId||e.organization_id!==organizationId)||
    member.plans.some(p=>p.userId!==member.userId))throw Error('INVALID_TEAM_MEMBER_SCOPE');
 const now=input.now??new Date();
 const summary=individualAnalytics({userId:member.userId,organizationId,
  evidence:member.evidence,profile:member.profile,plans:member.plans,
  catalog,narrative:null,attempts:[],seasons:[],months:6,now});
 const range=monthsBack(now,6);
 const evolution=competencyEvolution({scope:{userId:member.userId,organizationId},
  evidence:member.evidence,profile:member.profile,
  fromMonth:range.from,toMonth:range.to,now});
 const months=evolution.checkpoints.map(date=>date.slice(0,7));
 const heatmap=evolution.series.map(s=>({
  key:s.key,name:s.name,
  levels:s.points.map(point=>point.level),
 }));
 // This whitelist deliberately excludes owner-private narrative, attempts,
 // confidence, assistance, personal reasons, and unreviewed command history.
 return {
  visibility:'authorized_team_member' as const,
  userId:member.userId,displayName:member.displayName,organizationId,
  months,heatmap,
  stateCounts:summary.stateCounts,monthly:summary.monthly,map:summary.map,
  strengths:summary.strengths,opportunities:summary.opportunities,
  recommendations:summary.recommendations.map(({reason,...item})=>({...item,rationale:reason})),plan:summary.plan,
  argumentation:summary.argumentation,
  guarantees:summary.guarantees
 };
}
export type TeamMemberProfileData=ReturnType<typeof teamMemberProfile>;
