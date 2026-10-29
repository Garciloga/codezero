/** Evolution integration map — documentation as checked code, no runtime
 * toggles or entitlements. Paths below are canonical source ownership rules,
 * NOT instructions to create second copies of existing services. */
export type EvolutionFront='F1'|'F2'|'F3'|'F4'|'F5'|'F6';
export type EvolutionModule={
  readonly id:EvolutionFront;
  readonly feature:string;
  readonly existingCanonicals:readonly string[];
  readonly evolutionSources:readonly string[];
  readonly securityBoundary:'human_review'|'user_rls'|'aggregate_suppression'|'admin_transaction'|'disabled_contracts'|'reserved';
  readonly activation:'sandbox_opt_in'|'disabled'|'future';
  readonly requireDeploymentApproval:true;
};
export const EVOLUTION_MODULES:readonly EvolutionModule[]=[
  {id:'F1',feature:'SkillProof',existingCanonicals:[
    'lib/competency-matrix.ts','lib/role-training-reader.ts','lib/detroid/evidence-candidates.ts',
  ],evolutionSources:['lib/future-modules/skillproof.ts','lib/future-modules/skillproof-review.ts',
    'lib/future-modules/skillproof-application.ts','lib/future-modules/skillproof-supabase-repository.ts'],
   securityBoundary:'human_review',activation:'sandbox_opt_in',requireDeploymentApproval:true},
  {id:'F2',feature:'Career GPS',existingCanonicals:[
    'lib/detroid/competency-view.ts','lib/role-training-reader.ts',
    'lib/detroid/competency-catalog-reader.ts','lib/career-learning-path.ts',
  ],evolutionSources:['lib/future-modules/career-gps.ts',
    'lib/future-modules/career-gps-canonical.ts','lib/future-modules/career-gps-access.ts',
    'lib/future-modules/career-gps-server.ts'],
   securityBoundary:'user_rls',activation:'sandbox_opt_in',requireDeploymentApproval:true},
  {id:'F3',feature:'Learning impact',existingCanonicals:[
    'lib/orbit-analytics.ts','lib/business-intelligence/source.ts',
    'app/analytics/analytics-screen.tsx',
  ],evolutionSources:['lib/future-modules/learning-impact.ts'],
   securityBoundary:'aggregate_suppression',activation:'disabled',requireDeploymentApproval:true},
  {id:'F4',feature:'Bulk import',existingCanonicals:[
    'lib/workspace-sandbox.ts','lib/role-training-server.ts',
    'app/api/development-plan/route.ts',
  ],evolutionSources:['lib/future-modules/bulk-import.ts','lib/future-modules/bulk-import-plan.ts'],
   securityBoundary:'admin_transaction',activation:'disabled',requireDeploymentApproval:true},
  {id:'F5',feature:'Roadmap foundations',existingCanonicals:[
    'lib/competency-matrix.ts','lib/position-curriculum.ts',
    'lib/detroid/competency-catalog-port.ts',
  ],evolutionSources:['lib/roadmap-foundations/catalog.ts','lib/roadmap-foundations/contracts.ts'],
   securityBoundary:'disabled_contracts',activation:'disabled',requireDeploymentApproval:true},
  {id:'F6',feature:'Prisma delayed consequences (reserved)',existingCanonicals:[
    'lib/detroid/engine.ts','lib/detroid/attempt-service.ts',
  ],evolutionSources:[],securityBoundary:'reserved',activation:'future',
   requireDeploymentApproval:true},
] as const;

/** A deliberate inventory, not a routing table: every module explicitly
 * advertises its boundaries and none is allowed to self-enable in production. */
export function evolutionFront(id:EvolutionFront):EvolutionModule{
  const front=EVOLUTION_MODULES.find(item=>item.id===id);
  if(!front)throw Error('UNKNOWN_EVOLUTION_FRONT');
  return front;
}
export function hasEvolutionActivation(front:EvolutionModule):boolean{
  // No global switch can auto-enable unfinished capabilities.
  return false;
}
