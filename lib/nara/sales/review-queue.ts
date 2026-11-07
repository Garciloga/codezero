import type {ContactRoleSuggestion,SuggestedContactRole} from './contact-role-suggestions.ts';

export type ReviewCandidate = Readonly<{
 id:string;
 full_name:string|null;
 email:string|null;
 phone:string|null;
 department:string|null;
 sourceUrl:string|null;
 suggestion:ContactRoleSuggestion;
}>;

type BuyerRole=Extract<SuggestedContactRole,'leadership'|'people_training'|'operations'>;
export type ReviewFocus=BuyerRole|'missing';

function isBuyerRole(role:SuggestedContactRole):role is BuyerRole{
 return role==='leadership'||role==='people_training'||role==='operations';
}

/** Select only one plausible contact for manual research, NEVER for delivery or enrollment. */
export function suggestResearchContact<T extends ReviewCandidate>(contacts:readonly T[]):T|null{
 const eligible=contacts.filter(c=>isBuyerRole(c.suggestion.role));
 if(!eligible.length)return null;
 const score=(c:T)=>{
  const r=c.suggestion.role;
  return (c.suggestion.namedPerson?50:0)+
   (c.suggestion.evidence==='published_department'?20:0)+
   (c.sourceUrl?5:0)+(r==='leadership'?12:r==='people_training'?10:8);
 };
 return [...eligible].sort((a,b)=>score(b)-score(a)||
   String(a.email??a.phone??'').localeCompare(String(b.email??b.phone??''),'es'))[0]??null;
}

/** Label a research hypothesis, not an identity verification or permission to contact. */
export function focusForReview(candidate:ReviewCandidate|null):ReviewFocus{
 const role=candidate?.suggestion.role;
 return role&&isBuyerRole(role)?role:'missing';
}

export function salesAngleForReview(focus:ReviewFocus):string{
 switch(focus){
  case 'leadership':return 'Suite modular: coordinación del equipo, competencias y decisiones con Prisma';
  case 'people_training':return 'Formación por puesto, evidencias de competencias y escenarios Prisma';
  case 'operations':return 'Clock-in, Time Tracking y Time Off integrados al desarrollo de equipos';
  case 'missing':return 'Identificar primero al responsable de RH u Operaciones y validar necesidades';
 }
}
