import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowRight,BookOpenCheck,CheckCircle2,ClipboardList,Compass,GitBranch,GraduationCap,ShieldCheck,Target,UserRound,Workflow} from 'lucide-react';
import {requireOrganization} from '../../../../lib/organization-server';
import LocalizedContent from '../../../components/localization/server';
import styles from './my-trajectory.module.css';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";

export const dynamic='force-dynamic';
export const metadata={title:'Mi trayectoria profesional 360 · Garciloga',robots:{index:false,follow:false}};

/** Only the actor's own membership, assignment and practice evidence are passed to this page. */
export default async function MyTrajectory360({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const d=await requireOrganization(organizationId,['owner','admin','manager','supervisor','learner']);
 const me=d.people.find(p=>p.user_id===d.user.id&&p.active);
 if(!me)notFound();
 const ownCareer=await d.supabase.from('organization_memberships')
  .select('career_target_title,learning_position_key')
  .eq('organization_id',organizationId).eq('user_id',d.user.id).eq('active',true).maybeSingle();
 const objective=ownCareer.error?null:ownCareer.data?.career_target_title??null;
 const route=ownCareer.error?null:ownCareer.data?.learning_position_key??null;
 const scored=me.competencies.filter(s=>s.score!==null&&Number.isFinite(s.score)&&s.score>=0&&s.score<=100)
  .sort((a,b)=>a.name.localeCompare(b.name,'es'));
 const completed=Number.isSafeInteger(me.completed)?me.completed:0;
 const total=Number.isSafeInteger(me.total)?me.total:0;
 const progress=total>0&&completed<=total?Math.round(completed/total*100):null;
 const base='/teams/'+encodeURIComponent(organizationId);
 const steps=[
  {id:'puesto',label:'Puesto y contexto',detail:me.job_title??'Pendiente de definir con tu empresa',done:Boolean(me.job_title),href:base+'/my-onboarding',Icon:UserRound},
  {id:'formacion',label:'Formación asignada',detail:total+' actividades en tu espacio de aprendizaje',done:total>0,href:base+'/tasks',Icon:GraduationCap},
  {id:'evidencia',label:'Práctica documentada',detail:completed+' actividades completadas',done:completed>0,href:base+'/tasks',Icon:BookOpenCheck},
  {id:'decision',label:'Casos y decisiones',detail:'Tus decisiones se registran en sus módulos de aprendizaje; no se supone un resultado.',done:false,href:'/decisions',Icon:GitBranch},
  {id:'meta',label:'Siguiente objetivo',detail:objective??'Define una meta profesional con los controles permitidos.',done:Boolean(objective),href:'/dashboard',Icon:Compass}
 ];
 return <LocalizedContent><main className={'wrap '+styles.root}>
  <header className={styles.hero}><div><span className={styles.eyebrow}>GARCILOGA · TRAYECTORIA PERSONAL 360</span>
   <header className="gx-heading"><h1>Mi desarrollo, conectado a mis evidencias</h1></header><p><strong translate="no">{d.organization.name}</strong> · {me.display_name} · {me.job_title??'Puesto aún sin definir'}</p>
   <div className={styles.topActions}><Link href={base}>Mi equipo <ArrowRight size={15}/></Link><Link href="/dashboard">Mi espacio personal <ArrowRight size={15}/></Link></div></div>
   <span className={styles.private}><ShieldCheck size={18}/> Solo tu información</span></header>
  <section className={styles.stats} aria-label="Mi avance real">
   <article><span>Progreso en actividades asignadas</span><strong>{progress===null?'—':progress+'%'}</strong><small>Sin actividades asignadas, no se infiere progreso.</small></article>
   <article><span>Actividades completadas</span><strong>{completed} / {total}</strong><small>Datos de tus asignaciones actuales.</small></article>
   <article><span>Competencias con práctica evaluada</span><strong>{scored.length}</strong><small>No representa desempeño laboral.</small></article>
   <article><span>Meta profesional</span><strong className={styles.goal}>{objective??'Sin definir'}</strong><small>Declarada para este contexto empresarial.</small></article>
  </section>
  <section className={styles.panel}><div className={styles.heading}><span className={styles.eyebrow}>RUTA PERSONAL · PROCESOS REALES</span><h2>Del puesto al aprendizaje y la próxima decisión</h2>
   <p>Cada etapa abre el módulo donde puedes consultar o realizar una acción real. Ninguna etapa se completa automáticamente por visitar esta pantalla.</p></div>
   <div className={styles.journey}>{steps.map((step,i)=><article key={step.id} className={styles.step}>
    <div className={styles.node}><span className={step.done?styles.done:styles.pending}>{step.done?<CheckCircle2 size={19}/>:<step.Icon size={19}/>}</span>{i<steps.length-1&&<span className={styles.connector}/>}</div>
    <div><small>PASO {i+1}</small><h3>{step.label}</h3><p>{step.detail}</p><Link prefetch={false} href={step.href}>Abrir módulo <ArrowRight size={15}/></Link></div></article>)}</div>
  </section>
  <div className={styles.twoCol}><section className={styles.panel}><div className={styles.heading}><span className={styles.eyebrow}>MAPA PERSONAL DE PRÁCTICA</span><h2>Mis competencias</h2><p>Solo resultados evaluados de tus actividades. Los valores ausentes no se tratan como cero.</p></div>
   {scored.length?<div className={styles.skillList}>{scored.map(s=><div className={styles.skill} key={s.name}><div><strong>{s.name}</strong><span>{s.score}% de puntuación en práctica</span></div>
    <div className={styles.bar}><i style={{width:Math.max(0,Math.min(100,s.score??0))+'%'}}/></div></div>)}</div>
    :<p className={styles.empty}>Todavía no hay resultados de práctica calificados. Empieza con tus actividades asignadas.</p>}
   <Link className={styles.action} prefetch={false} href={base+'/tasks'}>Ver mis actividades y evaluaciones <ArrowRight size={15}/></Link></section>
   <section className={styles.panel}><div className={styles.heading}><span className={styles.eyebrow}>TAREAS Y EVIDENCIA</span><h2>Lo que tengo por desarrollar</h2></div>
    <div className={styles.workList}>{me.tasks.slice(0,10).map(task=><article key={task.activity_key}><ClipboardList size={17}/>
      <span><strong>{task.title}</strong><small>{task.competency||'Competencia por definir'}</small></span></article>)}</div>
    {me.tasks.length>10&&<p className={styles.empty}>Se muestran 10 de {me.tasks.length} actividades. Consulta el listado completo.</p>}
    {!me.tasks.length&&<p className={styles.empty}>Aún no tienes actividades asignadas en esta organización.</p>}
    <Link className={styles.action} prefetch={false} href={base+'/tasks'}>Continuar mi formación <ArrowRight size={15}/></Link>
   </section></div>
  <section className={styles.nextSteps}><div><Workflow size={25}/><h2>Mi siguiente decisión debe ser real</h2><p>Practica en Detroid, consulta el historial de tus decisiones y regresa a revisar tus evidencias. Esta pantalla no inventa consecuencias, historial mensual ni certificaciones.</p></div>
   <nav aria-label="Recorridos reales"><Link href="/detroid/experiencia" prefetch={false}>Entrar a Detroid <ArrowRight size={15}/></Link><Link href="/decisions" prefetch={false}>Mis decisiones <GitBranch size={16}/></Link></nav></section>
  <footer className={styles.footer}><ShieldCheck size={16}/> Información exclusiva de tu membresía en esta empresa. Los módulos de origen vuelven a comprobar el acceso y guardan sus operaciones.</footer>
 </main></LocalizedContent>;
}
