import Link from 'next/link';
import {COMPETENCIES} from '../../lib/competency-matrix';
import {passportProofSummary,type PassportProofRow} from '../../lib/evolution/skillproof/passport-summary';
import type {Locale} from '../../lib/localization/shared';
import styles from './passport-skillproof-panel.module.css';
const strings={
 es:{eyebrow:'GARCILOGA · EVIDENCIAS',title:'Validaciones SkillProof',intro:'Además de aprender y completar actividades, puedes solicitar una revisión humana independiente de tus evidencias.',approved:'Validadas por revisión humana',pending:'En revisión',evidence:'Evidencias revisadas',approvedOn:'Validada',requested:'Solicitada',none:'Aún no tienes SkillProof aprobadas.',nonePending:'No hay solicitudes pendientes.',unavailable:'No pudimos comprobar tus validaciones. La falta de datos no significa que tengas cero.',open:'Gestionar mis SkillProof',distinction:'SkillProof es una validación independiente de aprendizaje. No es una certificación formal ni una decisión laboral. Solo tú decides si generas un enlace verificable con caducidad y revocación.',privacy:'Este resumen es privado y está limitado a tu organización activa.',noOrg:'Vincula tu cuenta a una organización para solicitar SkillProof.'},
 en:{eyebrow:'GARCILOGA · EVIDENCE',title:'SkillProof validations',intro:'Beyond learning and completing activities, you can request independent human review of your evidence.',approved:'Human-approved proofs',pending:'Under review',evidence:'Reviewed evidence items',approvedOn:'Approved',requested:'Requested',none:'No approved SkillProof validations yet.',nonePending:'No requests are pending.',unavailable:'Unable to verify your proofs. Missing data is not treated as zero.',open:'Manage my SkillProofs',distinction:'SkillProof is an independent validation of learning evidence. It is not a formal certificate or employment decision. Only you choose whether to create expiring, revocable verification links.',privacy:'This summary is private and scoped to your active organization.',noOrg:'Join an organization to request SkillProof.'},
 pt:{eyebrow:'GARCILOGA · EVIDÊNCIAS',title:'Validações SkillProof',intro:'Além de estudar e completar atividades, você pode solicitar revisão humana independente de suas evidências.',approved:'Validadas por revisão humana',pending:'Em revisão',evidence:'Evidências revisadas',approvedOn:'Validada',requested:'Solicitada',none:'Ainda não há SkillProof aprovadas.',nonePending:'Nenhuma solicitação pendente.',unavailable:'Não conseguimos verificar suas validações. Dados ausentes não representam zero.',open:'Gerenciar minhas SkillProof',distinction:'SkillProof é uma validação independente de aprendizagem, não um certificado formal nem decisão trabalhista. Só você decide criar links verificáveis, temporários e revogáveis.',privacy:'Este resumo é privado e limitado à organização ativa.',noOrg:'Vincule-se a uma organização para solicitar SkillProof.'},
 fr:{eyebrow:'GARCILOGA · PREUVES',title:'Validations SkillProof',intro:'En plus de la formation, vous pouvez demander une vérification indépendante de vos preuves.',approved:'Validées par une personne',pending:'En cours de vérification',evidence:'Preuves examinées',approvedOn:'Validée',requested:'Demandée',none:'Aucune validation SkillProof approuvée pour le moment.',nonePending:'Aucune demande en cours.',unavailable:'Impossible de vérifier vos validations. Les données manquantes ne sont pas considérées comme zéro.',open:'Gérer mes SkillProof',distinction:'SkillProof est une vérification indépendante de l’apprentissage, et non un certificat officiel ni une décision professionnelle. Vous seul choisissez de créer des liens vérifiables, temporaires et révocables.',privacy:'Ce résumé est privé et limité à votre organisation active.',noOrg:'Rejoignez une organisation pour demander des SkillProof.'}
} as const;
export default function PassportSkillProofPanel({rows,userId,organizationId,locale}:{
 rows:readonly PassportProofRow[]|null;userId:string;organizationId:string|null;locale:Locale
}){
 const t=strings[locale]??strings.es;
 const data=organizationId?passportProofSummary(rows,userId,organizationId):null;
 const date=(value:string)=>new Intl.DateTimeFormat({es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'}[locale],{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));
 return <section className={styles.panel} aria-label={t.title}>
  <header className={styles.head}><p>{t.eyebrow}</p><h2>{t.title}</h2><span>{t.intro}</span></header>
  {!organizationId?<p role="status" className={styles.note}>{t.noOrg}</p>:
    data?.status==='unavailable'?<p role="status" className={styles.note}>{t.unavailable}</p>:data&&<>
     <div className={styles.metrics}>
      <div><strong>{data.approved.length}</strong><span>{t.approved}</span></div>
      <div><strong>{data.pending.length}</strong><span>{t.pending}</span></div>
     </div>
     <div className={styles.grid}>
      <div><h3>{t.approved}</h3>{data.approved.length?
       <ul>{data.approved.map(p=><li key={p.id}><strong>{COMPETENCIES[p.competency]}</strong><small>{t.evidence}: {p.evidenceCount}</small><small>{t.approvedOn}: {p.decidedAt&&date(p.decidedAt)}</small></li>)}</ul>:
       <p>{t.none}</p>}</div>
      <div><h3>{t.pending}</h3>{data.pending.length?
       <ul>{data.pending.map(p=><li key={p.id}><strong>{COMPETENCIES[p.competency]}</strong><small>{t.requested}: {date(p.requestedAt)}</small></li>)}</ul>:
       <p>{t.nonePending}</p>}</div>
     </div>
    </>}
  <div className={styles.foot}><p>{t.distinction} {t.privacy}</p>{organizationId&&<Link prefetch={false} href="/skillproof">{t.open} →</Link>}</div>
 </section>;
}
