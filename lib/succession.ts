/**
 * Bloque 3 · B3.7 · Sucesión. Sin decisiones automáticas: la preparación la estima una persona y la
 * persona candidata acepta o rechaza. La brecha de competencias es información formativa.
 */
export const READINESS={ready_now:'Lista ahora',one_two_years:'En 1 a 2 años',developing:'En desarrollo'} as const;
export type Readiness=keyof typeof READINESS;
export const isReadiness=(v:unknown):v is Readiness=>typeof v==='string'&&Object.hasOwn(READINESS,v);
export type Candidate={user_id:string;readiness:Readiness;accepted_at:string|null;declined_at:string|null};
export const candidateState=(c:Candidate)=>c.declined_at?'declined':c.accepted_at?'accepted':'pending';
/** Bench strength counts only people who accepted; pending or declined never count. */
export function bench(candidates:readonly Candidate[]){
 const ok=candidates.filter(c=>candidateState(c)==='accepted');
 return {ready_now:ok.filter(c=>c.readiness==='ready_now').length,one_two_years:ok.filter(c=>c.readiness==='one_two_years').length,developing:ok.filter(c=>c.readiness==='developing').length,pending:candidates.filter(c=>candidateState(c)==='pending').length};
}
