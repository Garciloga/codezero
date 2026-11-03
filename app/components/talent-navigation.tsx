import Link from 'next/link';
import {localeContext} from '../../lib/localization/server';
import {can,isTalentFeatureEnabled,type TalentActorRole,type OrgFlagRow,type TalentPermission,type TalentFlag} from '../../lib/talent/core';
const labels={
 es:['Navegación Talent','Operaciones','Entrevistas y evidencias','Hiring Room y ofertas','Finanzas','Inteligencia','Portal candidato','Onboarding y seguimiento','Simulaciones','Explorar talento'],
 en:['Talent navigation','Operations','Interviews and evidence','Hiring Room and offers','Finance','Intelligence','Candidate portal','Onboarding and follow-up','Simulations','Explore talent'],
 pt:['Navegação Talent','Operações','Entrevistas e evidências','Hiring Room e ofertas','Finanças','Inteligência','Portal do candidato','Integração e acompanhamento','Simulações','Explorar talentos'],
 fr:['Navigation Talent','Opérations','Entretiens et preuves','Hiring Room et offres','Finances','Intelligence','Portail candidat','Intégration et suivi','Simulations','Explorer les talents'],
};
/** Navigation reuses the shared grants; every destination also enforces its own authorization. */
export default async function TalentNavigation({org,role,flags}:{org:string;role:TalentActorRole;flags:OrgFlagRow[]}){
 const {locale}=await localeContext();const t=labels[locale as keyof typeof labels]??labels.es;
 const routes:[string,TalentPermission,TalentFlag,number,boolean][]=[
  ['/talent/empresa/'+org,'vacancies.read','talent.pipeline',9,true],
  ['/talent/operaciones/'+org,'vacancies.read','talent.pipeline',1,true],
  ['/talent/'+org+'/assessment','assessments.read','talent.assessments',2,true],
  ['/talent/'+org+'/hiring','shortlists.read','talent.shortlists',3,process.env.TALENT_HIRING_ENABLED==='1'],
  ['/talent/finance?organization='+org,'billing.read','talent.billing',4,true],
  ['/talent/inteligencia?organizationId='+org,'billing.read','talent.intelligence',5,process.env.TALENT_INTELLIGENCE_ENABLED==='1'],
  ['/talent/desarrollo?organization_id='+org,'candidates.read','talent.outcomes',7,process.env.TALENT_POSTHIRE_ENABLED==='1'],
  ['/talent/simulaciones','assessments.write','talent.assessments',8,process.env.TALENT_SIMULATIONS_ENABLED==='1'],
  ['/talent/candidate/'+org,'offers.read_own','talent.candidate_portal',6,true],
 ];
 return <nav aria-label={t[0]} style={{display:'flex',flexWrap:'wrap',gap:16,padding:'16px'}}>
  {routes.filter(([,permission,flag,,on])=>on&&can(role,permission)&&isTalentFeatureEnabled(flag,process.env,flags)).map(([href,,,label])=><Link key={href} href={href} prefetch={false}>{t[label]}</Link>)}
 </nav>;
}
