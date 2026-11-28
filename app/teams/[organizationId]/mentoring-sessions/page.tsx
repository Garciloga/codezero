import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {activeMentoringPair,type MentoringPair,type MentoringSession} from '../../../../lib/growth-suite/mentoring-sessions';
import {localeContext} from '../../../../lib/localization/server';
import styles from '../../../suite-desarrollo/suite.module.css';
import { Button, DatePicker, Select, TextArea } from "../../../ui";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
export const dynamic='force-dynamic';
export const metadata={title:'Sesiones de MentorMatch | Garciloga',robots:{index:false,follow:false}};
const messages={
 es:{title:'Sesiones y seguimiento de mentoría',intro:'Sólo las dos personas que aceptaron la mentoría pueden planear, confirmar y documentar sus sesiones. El mentor redacta el resumen; la otra persona valida el cierre.',new:'Proponer sesión',pair:'Mentoría activa',date:'Fecha y hora (UTC)',agenda:'Objetivo y agenda de la sesión',propose:'Proponer para aceptación',history:'Sesiones compartidas',none:'No hay mentorías aceptadas o sesiones pendientes.',accept:'Confirmar sesión',cancel:'Cancelar sesión',summary:'Resultados y siguientes compromisos',save:'Guardar resumen',complete:'Confirmar resultados y cerrar',saved:'Cambio registrado',error:'No se pudo guardar el cambio',back:'Mis mentorías',status:'Estado',privacy:'Solo los participantes activos pueden ver este historial. Sin sincronización automática con calendarios ni evaluaciones laborales.'},
 en:{title:'Mentoring sessions and progress',intro:'Only two people who mutually accepted can plan and confirm sessions. The mentor writes the summary; the mentee confirms closure.',new:'Propose a session',pair:'Active mentorship',date:'Date and time (UTC)',agenda:'Session objectives and agenda',propose:'Send session proposal',history:'Shared sessions',none:'No accepted mentorships or sessions.',accept:'Accept session',cancel:'Cancel',summary:'Outcomes and next commitments',save:'Save summary',complete:'Confirm outcomes and close',saved:'Change saved',error:'Unable to save',back:'My mentorships',status:'Status',privacy:'Only active participants can view the session history. No calendar sync or employment rating.'},
 pt:{title:'Sessões e acompanhamento de mentoria',intro:'Apenas participantes que aceitaram podem confirmar sessões. O mentor escreve os resultados e o aprendiz valida o encerramento.',new:'Propor sessão',pair:'Mentoria ativa',date:'Data e hora (UTC)',agenda:'Objetivos e agenda',propose:'Enviar proposta',history:'Sessões compartilhadas',none:'Sem mentorias aceitas ou sessões.',accept:'Confirmar sessão',cancel:'Cancelar',summary:'Resultados e compromissos',save:'Guardar resumo',complete:'Validar resultados e concluir',saved:'Alteração salva',error:'Não foi possível salvar',back:'Minhas mentorias',status:'Estado',privacy:'Apenas participantes ativos podem consultar. Sem agenda externa ou avaliação profissional.'},
 fr:{title:'Séances de mentorat et suivi',intro:'Seules les deux personnes consentantes peuvent planifier les séances. Le mentor rédige le résumé et le mentoré confirme la clôture.',new:'Proposer une séance',pair:'Mentorat actif',date:'Date et heure (UTC)',agenda:'Objectifs et programme',propose:'Proposer la séance',history:'Séances partagées',none:'Aucun mentorat actif ni séance.',accept:'Accepter la séance',cancel:'Annuler',summary:'Résultats et engagements',save:'Enregistrer le résumé',complete:'Confirmer les résultats et clore',saved:'Modification enregistrée',error:'Impossible d’enregistrer',back:'Mes mentorats',status:'Statut',privacy:'Seuls les participants actifs accèdent à cet historique. Aucun calendrier externe ou notation professionnelle.'}
} as const;
export default async function MentoringSessions({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 if(!growthAdvancedEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const s=await workspaceUser();if(!s)redirect('/login');
 const membership=await s.supabase.from('organization_memberships').select('active').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(membership.error||!membership.data)notFound();
 const admin=createAdminSupabase(),me=s.user.id;
 const [a,b]=await Promise.all([
  admin.from('mentoring_pairs').select('id,organization_id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
   .eq('organization_id',org).eq('mentor_id',me).is('ended_at',null).limit(70),
  admin.from('mentoring_pairs').select('id,organization_id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
   .eq('organization_id',org).eq('mentee_id',me).is('ended_at',null).limit(70)
 ]);
 if(a.error||b.error)throw Error('MENTORING_PAIRS_UNAVAILABLE');
 const candidate=[...(a.data??[]),...(b.data??[])] as MentoringPair[];
 const [members,rows]=await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true)
   .in('user_id',candidate.flatMap(p=>[p.mentor_id,p.mentee_id]).slice(0,140)),
  s.supabase.from('suite_mentoring_sessions').select('id,organization_id,pair_id,created_by,scheduled_at,agenda,state,summary,revision')
   .eq('organization_id',org).order('scheduled_at',{ascending:false}).limit(150)
 ]);
 if(members.error||rows.error)throw Error('MENTORING_SESSIONS_UNAVAILABLE');
 const names=new Map((members.data??[]).map(x=>[x.user_id,x.display_name]));
 const active=candidate.filter(p=>activeMentoringPair(p,me,org)&&names.has(p.mentor_id)&&names.has(p.mentee_id));
 const ids=new Set(active.map(p=>p.id));
 const sessions=((rows.data??[]) as MentoringSession[]).filter(row=>ids.has(row.pair_id));
 const q=await searchParams,{locale}=await localeContext(),t=messages[locale];
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · MENTORMATCH</span><header className="gx-heading"><h1>{t.title}</h1></header><p>{t.intro}</p><Link href={'/teams/'+org+'/feedback'}>{t.back} →</Link></header>
  {q.done&&<p role="status">{t.saved}</p>}{q.error&&<p role="alert">{t.error}</p>}
  <section className={styles.panel}><h2>{t.new}</h2>
   {!active.length?<p className={styles.muted}>{t.none}</p>:<form action="/api/teams/mentoring-sessions" method="post" className={styles.form}>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="propose"/>
    <Select label={t.pair} name="pair_id" mark="required" options={[...active.map((p) => ({ id: String(p.id), label: String(`${names.get(p.mentor_id)} / ${names.get(p.mentee_id)}`) }))]} />
    <DatePicker label={t.date} name="scheduled_at" mark="required" withTime />
    <TextArea label={t.agenda} name="agenda" maxLength={1800} minLength={10} isRequired rows={3} />
    <Button type="submit">{t.propose}</Button>
   </form>}
  </section>
  <section className={styles.panel}><h2>{t.history}</h2>
   {!sessions.length?<p className={styles.muted}>{t.none}</p>:<ul className={styles.focus}>
    {sessions.map(row=>{
     const pair=active.find(x=>x.id===row.pair_id)!;
     const fields=<><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="pair_id" value={row.pair_id}/><input type="hidden" name="session_id" value={row.id}/><input type="hidden" name="revision" value={row.revision}/></>;
     return <li key={row.id}>
      <strong>{names.get(pair.mentor_id)} / {names.get(pair.mentee_id)} · {row.scheduled_at.slice(0,16).replace('T',' ')} UTC</strong>
      <small>{t.status}: {row.state} · {row.revision}</small><p>{row.agenda}</p>
      {row.summary&&<p>{t.summary}: {row.summary}</p>}
      {row.state==='proposed'&&row.created_by!==me&&<form action="/api/teams/mentoring-sessions" method="post">{fields}<Button type="submit" name="action" value="accept">{t.accept}</Button></form>}
      {row.state==='accepted'&&pair.mentor_id===me&&<form action="/api/teams/mentoring-sessions" method="post" className={styles.form}>{fields}
       <TextArea label={t.summary} name="summary" maxLength={2500} minLength={10} defaultValue={row.summary} isRequired rows={3} />
       <Button type="submit" name="action" value="summarize">{t.save}</Button>
      </form>}
      {row.state==='accepted'&&pair.mentee_id===me&&row.summary.trim().length>=10&&<form action="/api/teams/mentoring-sessions" method="post">{fields}<Button type="submit" name="action" value="complete">{t.complete}</Button></form>}
      {['proposed','accepted'].includes(row.state)&&<form action="/api/teams/mentoring-sessions" method="post">{fields}<Button variant="secondary" type="submit" name="action" value="cancel">{t.cancel}</Button></form>}
     </li>;
    })}
   </ul>}
  </section>
  <p className={styles.footnote}>{t.privacy}</p>
 </main>;
}
