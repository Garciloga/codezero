import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {organizationView} from '../../../../lib/organization-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {localeContext} from '../../../../lib/localization/server';
import styles from '../../../suite-desarrollo/suite.module.css';
import '../project-workspace.css';
export const dynamic='force-dynamic';
export const metadata={title:'ProjectProof corporativo | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'ProjectProof · Revisión corporativa',intro:'Proyectos con revisión humana dentro del equipo que puedes gestionar. El estado de revisión no es una certificación automática.',total:'Entregas revisables',approved:'Con evidencia final validada',ongoing:'En revisión',name:'Integrante',date:'Registrado',state:'Estado',done:'Validado',pending:'Revisión pendiente',none:'Sin entregas visibles.',unavailable:'Los proyectos no están disponibles. No reemplazamos los datos faltantes por cero.',review:'Revisar entregas',flows:'Configurar revisores',back:'Suite de desarrollo',notice:'Solo se consultan los integrantes del alcance autorizado. No se muestran respuestas ni comentarios privados, y una entrega sin validación final no equivale a SkillProof ni a certificado.'},
 en:{title:'ProjectProof · Corporate review',intro:'Human-reviewed projects within the team you are authorized to manage. Review status is not automatic certification.',total:'Visible submissions',approved:'Final evidence validated',ongoing:'Under review',name:'Member',date:'Recorded',state:'Status',done:'Validated',pending:'Review pending',none:'No visible submissions.',unavailable:'Projects are unavailable. Missing data is not shown as zero.',review:'Review submissions',flows:'Configure reviewers',back:'Development Suite',notice:'Only members in your authorized scope are included. No private comments or answers are exposed. Pending submissions are neither SkillProof nor certification.'},
 pt:{title:'ProjectProof · Revisão corporativa',intro:'Projetos com revisão humana de equipes autorizadas.',total:'Entregas visíveis',approved:'Evidência final aprovada',ongoing:'Em revisão',name:'Integrante',date:'Registrado',state:'Estado',done:'Validado',pending:'Pendente',none:'Sem entregas visíveis.',unavailable:'Projetos indisponíveis.',review:'Revisar entregas',flows:'Configurar revisores',back:'Suite de desenvolvimento',notice:'Somente integrantes permitidos, sem comentários privados. Entregas não são certificações automáticas.'},
 fr:{title:'ProjectProof · Revue d’entreprise',intro:'Projets validés par des personnes au sein des équipes autorisées.',total:'Soumissions visibles',approved:'Preuves finales validées',ongoing:'En cours de revue',name:'Membre',date:'Enregistré',state:'État',done:'Validé',pending:'En attente',none:'Aucune soumission visible.',unavailable:'Projets indisponibles.',review:'Réviser les travaux',flows:'Configurer les réviseurs',back:'Suite de développement',notice:'Seuls les membres autorisés sont inclus, sans commentaires privés. Une soumission n’est pas une certification automatique.'}
} as const;
export default async function CorporateProjectProof({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const view=await organizationView(org,['owner','admin','manager','supervisor']);
 if(!view)redirect('/dashboard');
 const {locale}=await localeContext(),t=copy[locale];
 const visible=new Map(view.people.map(p=>[p.user_id,p.display_name]));
 const ids=[...visible.keys()].filter(isUuid);
 const r=ids.length?await createAdminSupabase().from('learning_project_review_runs')
  .select('submission_id,organization_id,learner_id,state,current_stage,final_evidence_id,created_at')
  .eq('organization_id',org).in('learner_id',ids).order('created_at',{ascending:false}).limit(200):{data:[],error:null};
 const rows=(r.data??[]).filter(x=>visible.has(x.learner_id)&&x.organization_id===org);
 const validated=rows.filter(x=>Boolean(x.final_evidence_id)).length;
 return <main className={'wrap '+styles.page+' team-project-workspace team-project-proof'}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · PROJECTPROOF</span><header className="gx-heading"><h1>{t.title}</h1></header><p>{t.intro}</p><Link href="/suite-desarrollo" prefetch={false}>{t.back} →</Link></header>
  <nav className="project-jumps" aria-label="ProjectProof">{!r.error&&<a href="#entregas">{t.ongoing}</a>}<a href="#acciones">{t.review}</a></nav>
  {r.error?<section role="status" className={styles.panel}>{t.unavailable}</section>:<>
   <section className={styles.metrics}><div><strong>{rows.length}</strong><span>{t.total}</span></div><div><strong>{validated}</strong><span>{t.approved}</span></div></section>
   <section id="entregas" className={styles.panel}><h2>{t.ongoing}</h2>
    {rows.length?<ul className={styles.focus}>{rows.map(x=><li key={x.submission_id}><strong translate="no">{visible.get(x.learner_id)}</strong><small>{t.date}: {x.created_at.slice(0,10)} · {t.state}: {x.final_evidence_id?t.done:t.pending}</small></li>)}</ul>:<p className={styles.muted}>{t.none}</p>}
   </section>
  </>}
  <nav id="acciones" className={styles.actions} aria-label="Acciones de revisión"><Link prefetch={false} href={'/role-training/review?organization_id='+org}>{t.review}</Link><Link prefetch={false} href={'/role-training/approval-flow?organization_id='+org}>{t.flows}</Link></nav>
  <p className={styles.footnote}>{t.notice}</p>
 </main>;
}
