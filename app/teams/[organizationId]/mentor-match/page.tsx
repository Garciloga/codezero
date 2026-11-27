import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {mentorSuggestions,TOPICS,type MentorPreference} from '../../../../lib/growth-suite/mentor-match';
import styles from '../../../suite-desarrollo/suite.module.css';
import {localeContext} from '../../../../lib/localization/server';
import { Button, Select, TextArea } from "../../../ui";
const copy={
 es:{intro:'Encuentra colegas que ofrecen mentoría voluntaria en tus temas de interés. Las propuestas necesitan aceptación de ambas personas.',back:'Volver a Desarrollo integral',ok:'Preferencias actualizadas.',error:'No se pudieron guardar las preferencias.',preferences:'Preferencias y consentimiento',topics:'Mis intereses y temas de mentoría (máximo cinco)',language:'Idioma',consent:'Quiero aparecer como mentor disponible para colegas de esta empresa.',save:'Guardar preferencias',delete:'Eliminar preferencias y retirarme del directorio',suggested:'Mentores sugeridos',choose:'Elige temas para descubrir coincidencias.',none:'Todavía no hay mentores voluntarios en esos temas.',same:'Mismo idioma',goal:'Objetivo de mentoría (10 a 1000 caracteres)',propose:'Solicitar mentoría · requiere aceptación',privacy:'La coincidencia solo usa intereses e idioma elegidos, no rendimiento laboral. Puedes retirar el consentimiento en cualquier momento.',invitations:'Ver invitaciones y mentorías',sessions:'Sesiones y seguimiento'},
 en:{intro:'Find colleagues who voluntarily offer mentoring in your areas of interest. Both people must accept any proposal.',back:'Back to Development Suite',ok:'Preferences updated.',error:'Could not save your preferences.',preferences:'Preferences and consent',topics:'My interests and mentoring topics (up to five)',language:'Language',consent:'I agree to appear as an available mentor to colleagues in this organization.',save:'Save preferences',delete:'Delete my preferences and leave the directory',suggested:'Suggested mentors',choose:'Choose topics to find matches.',none:'No colleagues have opted into mentoring in these topics yet.',same:'Same language',goal:'Mentoring goal (10 to 1000 characters)',propose:'Request mentoring · requires acceptance',privacy:'Matching uses only self-selected interests and language, never employment ratings. You may withdraw consent at any time.',invitations:'View invitations and mentorships',sessions:'Sessions and progress'},
 pt:{intro:'Encontre colegas que oferecem mentoria voluntária nos seus temas de interesse. Ambas as pessoas precisam aceitar.',back:'Voltar ao Desenvolvimento integral',ok:'Preferências atualizadas.',error:'Não foi possível guardar.',preferences:'Preferências e consentimento',topics:'Meus interesses e temas de mentoria (até cinco)',language:'Idioma',consent:'Aceito aparecer como mentor disponível para colegas desta empresa.',save:'Guardar preferências',delete:'Apagar preferências e sair do diretório',suggested:'Mentores sugeridos',choose:'Escolha temas para encontrar afinidades.',none:'Ainda não há mentores voluntários nesses temas.',same:'Mesmo idioma',goal:'Objetivo da mentoria (10 a 1000 caracteres)',propose:'Solicitar mentoria · requer aceitação',privacy:'A busca utiliza apenas interesses e idioma selecionados, nunca avaliações profissionais. Retire seu consentimento quando quiser.',invitations:'Ver convites e mentorias',sessions:'Sessões e acompanhamento'},
 fr:{intro:'Trouvez des collègues qui proposent volontairement du mentorat sur vos sujets. Chaque proposition exige un accord mutuel.',back:'Retour au Développement intégral',ok:'Préférences enregistrées.',error:'Impossible d’enregistrer.',preferences:'Préférences et consentement',topics:'Mes centres d’intérêt (cinq au maximum)',language:'Langue',consent:'J’accepte de figurer comme mentor disponible pour les collègues de mon entreprise.',save:'Enregistrer les préférences',delete:'Supprimer mes préférences et quitter le répertoire',suggested:'Mentors suggérés',choose:'Choisissez des sujets pour voir les correspondances.',none:'Aucun collègue volontaire sur ces sujets pour le moment.',same:'Même langue',goal:'Objectif du mentorat (10 à 1000 caractères)',propose:'Demander du mentorat · accord requis',privacy:'Les suggestions utilisent seulement les intérêts et langues choisis, jamais les évaluations. Retirez votre accord à tout moment.',invitations:'Voir les invitations et mentorats',sessions:'Séances et suivi'}
} as const;
const labels={
 es:{leadership:'Liderazgo',communication:'Comunicación','customer-success':'Customer Success',sales:'Ventas',technical:'Tecnología',operations:'Operaciones',data:'Datos',career:'Carrera'},
 en:{leadership:'Leadership',communication:'Communication','customer-success':'Customer Success',sales:'Sales',technical:'Technology',operations:'Operations',data:'Data',career:'Career'},
 pt:{leadership:'Liderança',communication:'Comunicação','customer-success':'Customer Success',sales:'Vendas',technical:'Tecnologia',operations:'Operações',data:'Dados',career:'Carreira'},
 fr:{leadership:'Leadership',communication:'Communication','customer-success':'Customer Success',sales:'Ventes',technical:'Technologie',operations:'Opérations',data:'Données',career:'Carrière'}
} as const;

export const dynamic='force-dynamic';
export const metadata={title:'MentorMatch | Garciloga',robots:{index:false,follow:false}};
export default async function MentorMatch({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 if(!growthAdvancedEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const membership=await session.supabase.from('organization_memberships').select('active,display_name')
  .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(membership.error||!membership.data)notFound();
 const [rows,peers]=await Promise.all([
  session.supabase.from('suite_mentor_preferences').select('organization_id,user_id,topics,language,open_to_mentor,consent_at').eq('organization_id',org).limit(300),
  createAdminSupabase().rpc('my_colleagues',{p_org:org,p_actor:session.user.id})
 ]);
 if(rows.error||peers.error)throw Error('MENTOR_MATCH_UNAVAILABLE');
 const names=new Map(((peers.data??[]) as {user_id:string;display_name:string}[]).map(p=>[p.user_id,p.display_name]));
 const myself=((rows.data??[]) as MentorPreference[]).find(p=>p.user_id===session.user.id);
 const matches=mentorSuggestions(session.user.id,org,myself?.topics??[],myself?.language??'es',((rows.data??[]) as MentorPreference[])).filter(m=>names.has(m.id));
 const q=await searchParams;
 const {locale}=await localeContext(),t=copy[locale];
 const topicLabels:Record<string,string>=labels[locale];
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · MENTORMATCH</span><header className="gx-heading"><h1>MentorMatch</h1></header><p>{t.intro}</p><Link href="/suite-desarrollo" prefetch={false}>{t.back} →</Link></header>
  {q.done&&<p role="status">{t.ok}</p>}{q.error&&<p role="alert">{t.error}</p>}
  <section className={styles.panel}><h2>{t.preferences}</h2>
   <form action="/api/teams/mentor-match" method="post" className={styles.form}>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="save"/>
    <fieldset className="gds-choice-columns"><legend>{t.topics}</legend>
     {TOPICS.map(k=><label key={k} style={{display:'flex',gap:10,alignItems:'center',minHeight:44}}>
      <input type="checkbox" name="topic" value={k} defaultChecked={myself?.topics.includes(k)??false}/>{topicLabels[k]}
     </label>)}</fieldset>
    <Select label={t.language} name="language" defaultValue={myself?.language??'es'} options={[...['es','en','pt','fr'].map((k) => ({ id: String(k), label: String(k.toUpperCase()) }))]} />
    <label style={{display:'flex',gap:10,alignItems:'center'}}><input type="checkbox" name="consent" value="yes" defaultChecked={myself?.open_to_mentor??false}/>{t.consent}</label>
    <button className={styles.primary}>{t.save}</button>
   </form>
   {myself&&<form action="/api/teams/mentor-match" method="post"><input type="hidden" name="organization_id" value={org}/><Button variant="secondary" type="submit" name="action" value="remove">{t.delete}</Button></form>}
  </section>
  <section className={styles.panel}><h2>{t.suggested} · {matches.length}</h2>
   {!myself?.topics.length?<p className={styles.muted}>{t.choose}</p>:matches.length===0?<p className={styles.muted}>{t.none}</p>:
    <ul className={styles.focus}>{matches.map(m=><li key={m.id}>
     <strong translate="no">{names.get(m.id)}</strong>
     <small>{m.shared.map(k=>topicLabels[k]).join(' · ')}{m.languageMatch?' · '+t.same:''}</small>
     <form method="post" action="/api/teams/feedback">
      <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="propose"/>
      <input type="hidden" name="other_id" value={m.id}/><input type="hidden" name="role" value="mentee"/>
      <TextArea label={t.goal} name="goal" maxLength={1000} minLength={10} isRequired rows={2} />
      <button className={styles.primary}>{t.propose}</button>
     </form>
    </li>)}</ul>}
  </section>
  <p className={styles.footnote}>{t.privacy}</p>
  <nav className={styles.actions}><Link href={'/teams/'+org+'/feedback'}>{t.invitations} →</Link><Link href={'/teams/'+org+'/mentoring-sessions'}>{t.sessions} →</Link></nav>
 </main>;
}
