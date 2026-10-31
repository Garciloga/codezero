import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {mentorSuggestions,TOPICS,type MentorPreference} from '../../../../lib/growth-suite/mentor-match';
import styles from '../../../suite-desarrollo/suite.module.css';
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
 const topicLabels:Record<string,string>={leadership:'Liderazgo',communication:'Comunicación','customer-success':'Customer Success',sales:'Ventas',technical:'Tecnología',operations:'Operaciones',data:'Datos',career:'Carrera'};
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · MENTORMATCH</span><h1>MentorMatch</h1><p>Encuentra colegas que voluntariamente ofrecen mentoría en temas de tu interés. No usamos calificaciones, datos de desempeño ni perfiles de otras empresas. Las propuestas solo se activan cuando ambas personas aceptan.</p><Link href="/suite-desarrollo" prefetch={false}>Volver a Desarrollo integral →</Link></header>
  {q.done&&<p role="status">Preferencias actualizadas.</p>}{q.error&&<p role="alert">No se pudieron guardar las preferencias.</p>}
  <section className={styles.panel}><h2>Preferencias y consentimiento</h2>
   <form action="/api/teams/mentor-match" method="post" className={styles.form}>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="save"/>
    <fieldset><legend>Mis intereses y temas de mentoría (máximo cinco)</legend>
     {TOPICS.map(k=><label key={k} style={{display:'flex',gap:10,alignItems:'center',minHeight:44}}>
      <input type="checkbox" name="topic" value={k} defaultChecked={myself?.topics.includes(k)??false}/>{topicLabels[k]}
     </label>)}</fieldset>
    <label>Idioma<select name="language" defaultValue={myself?.language??'es'}>{['es','en','pt','fr'].map(k=><option key={k} value={k}>{k.toUpperCase()}</option>)}</select></label>
    <label style={{display:'flex',gap:10,alignItems:'center'}}><input type="checkbox" name="consent" value="yes" defaultChecked={myself?.open_to_mentor??false}/>Deseo aparecer como mentor disponible ante colegas de esta empresa.</label>
    <button className={styles.primary}>Guardar preferencias</button>
   </form>
   {myself&&<form action="/api/teams/mentor-match" method="post"><input type="hidden" name="organization_id" value={org}/><button className="btn secondary" name="action" value="remove">Eliminar mis preferencias y retirarme del directorio</button></form>}
  </section>
  <section className={styles.panel}><h2>Mentores sugeridos · {matches.length}</h2>
   {!myself?.topics.length?<p className={styles.muted}>Elige tus temas de interés para ver coincidencias.</p>:matches.length===0?<p className={styles.muted}>Todavía no hay colegas que hayan autorizado una mentoría en esos temas.</p>:
    <ul className={styles.focus}>{matches.map(m=><li key={m.id}>
     <strong translate="no">{names.get(m.id)}</strong>
     <small>{m.shared.map(k=>topicLabels[k]).join(' · ')}{m.languageMatch?' · Mismo idioma':''}</small>
     <form method="post" action="/api/teams/feedback">
      <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="propose"/>
      <input type="hidden" name="other_id" value={m.id}/><input type="hidden" name="role" value="mentee"/>
      <label>Objetivo de mentoría (10 a 1000 caracteres)<textarea name="goal" required minLength={10} maxLength={1000} rows={2}/></label>
      <button className={styles.primary}>Proponer mentoría · requiere aceptación</button>
     </form>
    </li>)}</ul>}
  </section>
  <p className={styles.footnote}>Las sugerencias son ordenadas únicamente por temas e idioma seleccionados. Puedes cambiar o retirar tu consentimiento en cualquier momento. Para aceptar o terminar una propuesta, utiliza la página de Feedback y mentorías.</p>
  <nav className={styles.actions}><Link href={'/teams/'+org+'/feedback'}>Ver mis invitaciones y mentorías →</Link><Link href={'/teams/'+org+'/mentoring-sessions'}>Sesiones y seguimiento de mentorías →</Link></nav>
 </main>;
}
