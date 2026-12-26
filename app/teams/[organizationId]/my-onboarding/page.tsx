import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {evaluateOnboarding,type OnboardingState} from '../../../../lib/people-development';
import {localeContext} from '../../../../lib/localization/server';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import styles from '../team-journey.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Mi incorporación 30/60/90 | Garciloga',robots:{index:false,follow:false}};

const copy={
 es:{title:'Mi incorporación · 30 / 60 / 90 días',intro:'Revisa tus hitos reales de incorporación y qué puedes practicar después. Solo tu responsable autorizado confirma los hitos manuales.',done:'Cumplidos',next:'Mi siguiente paso',noNext:'Todos los hitos disponibles están completados.',phase:'Primeros',days:'días',pending:'Pendiente',completed:'Completado',manual:'Requiere confirmación de tu responsable',practice:'Se verifica con tu práctica',plan:'Depende del plan de desarrollo',academy:'Academia de mi empresa',training:'Formación por puesto',back:'Volver al equipo',empty:'Tu incorporación todavía no está disponible; consulta al responsable de tu equipo.',privacy:'La información se obtiene de registros y prácticas verificadas; no representa una evaluación de desempeño.'},
 en:{title:'My onboarding · 30 / 60 / 90 days',intro:'Review your actual onboarding milestones and next steps. Only authorized managers can confirm manual milestones.',done:'Completed',next:'My next step',noNext:'All available milestones are complete.',phase:'First',days:'days',pending:'Pending',completed:'Completed',manual:'Requires manager confirmation',practice:'Verified through practice',plan:'Depends on your development plan',academy:'My company academy',training:'Role training',back:'Back to team',empty:'Onboarding is not yet available for your profile.',privacy:'Based on recorded evidence and practice; not an employee performance assessment.'},
 pt:{title:'Minha integração · 30 / 60 / 90 dias',intro:'Veja seus marcos reais e próximos passos. Apenas gestores autorizados confirmam marcos manuais.',done:'Concluídos',next:'Meu próximo passo',noNext:'Todos os marcos disponíveis foram concluídos.',phase:'Primeiros',days:'dias',pending:'Pendente',completed:'Concluído',manual:'Requer confirmação da liderança',practice:'Verificado pela prática',plan:'Depende do plano de desenvolvimento',academy:'Academia da empresa',training:'Treinamento do cargo',back:'Voltar à equipe',empty:'A integração ainda não está disponível para você.',privacy:'Dados de evidências e práticas, não avaliações de desempenho.'},
 fr:{title:'Mon intégration · 30 / 60 / 90 jours',intro:'Consultez vos étapes réelles et les prochaines actions. Seuls les responsables autorisés confirment les étapes manuelles.',done:'Terminées',next:'Ma prochaine étape',noNext:'Toutes les étapes disponibles sont achevées.',phase:'Premiers',days:'jours',pending:'À faire',completed:'Terminé',manual:'Confirmation du responsable requise',practice:'Vérifié par les exercices',plan:'Selon votre plan de développement',academy:'Académie de mon entreprise',training:'Formation du poste',back:'Retour à l’équipe',empty:'Votre intégration n’est pas encore disponible.',privacy:'Basé sur des preuves vérifiées, pas une évaluation professionnelle.'}
} as const;

export default async function MyOnboarding({params}:{params:Promise<{organizationId:string}>}){
 if(!toolLabsEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const s=await workspaceUser();if(!s)redirect('/login');
 const member=await s.supabase.from('organization_memberships')
  .select('active,member_kind').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(member.error||!member.data||member.data.member_kind==='partner')notFound();
 // This RPC is scoped to the authenticated actor and explicitly to the same user.
 const r=await createAdminSupabase().rpc('onboarding_state_v2',{
  p_org:org,p_actor:s.user.id,p_user:s.user.id
 });
 if(r.error)throw Error('PERSONAL_ONBOARDING_UNAVAILABLE');
 type Row=OnboardingState&{user_id:string;position_key:string|null};
 const own=((r.data??[]) as Row[]).find(x=>x.user_id===s.user.id);
 const {locale}=await localeContext(),t=copy[locale];
 if(!own)return <main className={'wrap '+styles.page}><header className={styles.hero}><div><p className={styles.eyebrow}>GARCILOGA · ONBOARDING</p><h1>{t.title}</h1></div></header><p className={styles.status} role="status">{t.empty}</p></main>;
 const evaluation=evaluateOnboarding(own,own.position_key);
 const next=evaluation.items.find(x=>!x.done);
 const position=own.position_key&&Object.hasOwn(ROLE_WORKFLOWS,own.position_key)
  ?ROLE_WORKFLOWS[own.position_key as keyof typeof ROLE_WORKFLOWS].title:null;
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><div><span className={styles.eyebrow}>GARCILOGA · ONBOARDING</span><h1>{t.title}</h1><p>{t.intro}</p>
   {position&&<span className="pill">{position}</span>}
  </div></header>
  <section className={styles.panel}>
   <div className={styles.next}><div><span className={styles.eyebrow}>{t.done}</span><strong>{evaluation.done} / {evaluation.total}</strong><progress value={evaluation.done} max={evaluation.total||1} style={{width:'100%'}}/></div><div><span className={styles.eyebrow}>{t.next}</span><h2>{next?.title??t.noNext}</h2>{next&&<small>{next.kind==='manual'?t.manual:next.kind==='plan'?t.plan:t.practice}</small>}</div></div>
  </section>
  {evaluation.phases.map(phase=><section className={styles.panel} key={phase.phase}>
   <h2>{t.phase} {phase.phase} {t.days} · {phase.done}/{phase.total}</h2>
   <ul className={styles.phaseList}>{evaluation.items.filter(x=>x.phase===phase.phase).map(item=><li key={item.key}>
    <strong>{item.done?t.completed:t.pending} · {item.title}</strong>
    <p>{item.detail}</p><small>{item.kind==='manual'?t.manual:item.kind==='plan'?t.plan:t.practice}</small>
   </li>)}</ul>
  </section>)}
  <nav className={styles.actions}><Link className="btn secondary" href={'/teams/'+org+'/academy'}>{t.academy}</Link><Link className="btn secondary" href={'/role-training?organization_id='+org}>{t.training}</Link><Link className="btn secondary" href={'/teams/'+org}>{t.back}</Link></nav>
  <p className="muted">{t.privacy}</p>
 </main>;
}
