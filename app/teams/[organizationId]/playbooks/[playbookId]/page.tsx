import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {totalMinutes} from '../../../../../lib/course-editorial';
import {lessonExists,lessonKey,parseLessonRef} from '../../../../../lib/published-courses';
import {PLAYBOOK_STATES,playbookProgress,playbooksEnabled,type PlaybookState} from '../../../../../lib/company-playbooks';
import {playbookContext,playbookTeamProgress} from '../../../../../lib/company-playbooks-server';
import {PLAYBOOK_ERRORS} from '../errors';
import {buttonClass} from '../../../../ui';
import styles from '../playbooks.module.css';
export const dynamic='force-dynamic';

/** Lectura paso a paso de un playbook. Quien edita ve además acciones y el avance del equipo visible. */
export default async function Playbook({params,searchParams}:{params:Promise<{organizationId:string;playbookId:string}>;searchParams:Promise<{m?:string;l?:string;error?:string;done?:string}>}){
 const {organizationId:org,playbookId:id}=await params;if(!isUuid(org)||!isUuid(id)||!playbooksEnabled())notFound();
 const c=await playbookContext(org);if(!c)redirect('/dashboard');
 const p=c.playbooks.find(x=>x.id===id);if(!p)notFound();
 const q=await searchParams,content=p.content,published=p.state==='published';
 if(!content)return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Playbook</h1></header><p role="alert">El contenido guardado no es válido. Edítalo para corregirlo.</p></main></LocalizedContent>;
 const reads=published?await c.supabase.from('organization_playbook_reads').select('version,module_index,lesson_index').eq('user_id',c.user.id).eq('playbook_id',id).eq('version',p.version):null;
 const refs=(reads?.data??[]).map(r=>({version:r.version,module:r.module_index,lesson:r.lesson_index})),done=new Set(refs.map(lessonKey));
 const progress=playbookProgress(content,p.version,refs);
 const requested=parseLessonRef(q.m,q.l),current=requested&&lessonExists(content,requested)?requested:progress.next??{module:0,lesson:0};
 const step=content.modules[current.module].lessons[current.lesson],isRead=done.has(lessonKey(current));
 const flat=content.modules.flatMap((m,mi)=>m.lessons.map((_,li)=>({module:mi,lesson:li}))),pos=flat.findIndex(r=>lessonKey(r)===lessonKey(current));
 const href=(r:{module:number;lesson:number})=>`/teams/${org}/playbooks/${id}?m=${r.module}&l=${r.lesson}`;
 const team=c.editor&&published?await playbookTeamProgress(c,p):[];
 const action=(name:string,label:string,secondary=false)=><form method="post" action="/api/teams/playbooks"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="playbook_id" value={id}/><button className={buttonClass({variant:secondary?'secondary':'primary'})} name="action" value={name}>{label}</button></form>;
 return <LocalizedContent><main className={`wrap playbook ${styles.page}`}>
  <p><Link prefetch={false} href={`/teams/${org}/playbooks`}>← Playbooks de la empresa</Link></p>
  <header className={`playbook-header ${styles.readerHeader}`}>{c.editor&&<span className="pill">{PLAYBOOK_STATES[p.state as PlaybookState]}{p.version?' · versión '+p.version:''}</span>}<div className="gx-heading"><h1>{content.title}</h1></div><p className="muted">{content.audience}</p><p>{content.summary}</p><p className="playbook-meta">{totalMinutes(content)} min en total</p>
   {published&&<p className="playbook-progress" data-percent={progress.percent}><progress max={100} value={progress.percent} aria-label="Avance del playbook"/> {progress.read} de {progress.total} pasos leídos</p>}</header>
  {q.error&&<p role="alert">{PLAYBOOK_ERRORS[q.error]??PLAYBOOK_ERRORS.SAVE_FAILED}</p>}
  {q.done==='save'&&<p role="status">Borrador guardado. Publícalo para que tu equipo lo vea.</p>}{q.done==='publish'&&<p role="status">Playbook publicado.</p>}{q.done==='read'&&<p role="status">Paso marcado como leído.</p>}
  {reads?.error&&<p role="alert">No pudimos cargar tu avance.</p>}
  {c.editor&&<div className={`playbook-actions ${styles.actions}`}><Link prefetch={false} className={buttonClass({variant:'secondary'})} href={`/teams/${org}/playbooks/${id}/edit`}>Editar</Link>{p.state==='draft'&&action('publish','Publicar')}{action('archive','Archivar',true)}</div>}
  <div className={`playbook-layout ${styles.readerLayout}`}>
   <details className={`learning-outline ${styles.outline}`} open><summary>Pasos del playbook</summary>
   <nav className="playbook-index" aria-label="Pasos del playbook"><ol>{content.modules.map((m,mi)=><li key={mi}><h2>{m.title}</h2><ol>{m.lessons.map((l,li)=>{const r={module:mi,lesson:li},active=lessonKey(r)===lessonKey(current);
    return <li key={li} data-read={done.has(lessonKey(r))?'true':undefined}><Link prefetch={false} href={href(r)} aria-current={active?'page':undefined}>{l.title}</Link> <span className="muted">· {l.minutes} min{done.has(lessonKey(r))?' · leído':''}</span></li>;})}</ol></li>)}</ol></nav></details>
   <article className={`card playbook-step ${styles.step}`} aria-labelledby="step-title">
    <p className="muted">Módulo {current.module+1} · {content.modules[current.module].title}</p><h2 id="step-title">{step.title}</h2><p className="muted">{step.minutes} min</p>
    <div className="playbook-body">{step.body.split(/\n{2,}/).map((para,i)=><p key={i}>{para}</p>)}</div>
    {published&&!isRead&&<form method="post" action="/api/teams/playbooks"><input type="hidden" name="action" value="read"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="playbook_id" value={id}/><input type="hidden" name="module" value={current.module}/><input type="hidden" name="lesson" value={current.lesson}/><button className={buttonClass({})}>Marcar como leído</button></form>}
    <nav className={`playbook-pager ${styles.pager}`} aria-label="Pasos">{flat[pos-1]&&<Link prefetch={false} className={buttonClass({variant:'secondary'})} href={href(flat[pos-1])}>Anterior</Link>}{flat[pos+1]&&<Link prefetch={false} className={buttonClass({})} href={href(flat[pos+1])}>Siguiente</Link>}</nav>
   </article>
  </div>
  {c.editor&&published&&<section className={`card playbook-team ${styles.team}`}><h2>Avance del equipo · versión {p.version}</h2>
   {team.length?<div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Avance del equipo"><table><thead><tr><th scope="col">Persona</th><th scope="col">Pasos leídos</th><th scope="col">Avance</th></tr></thead><tbody>
    {team.map(t=><tr key={t.user_id}><th scope="row" translate="no">{t.name}</th><td>{t.read} de {t.total}</td><td>{t.percent}%</td></tr>)}</tbody></table></div>:<p className="gds-empty-inline">No hay personas visibles para ti en esta organización.</p>}
   <p className="muted">Solo ves a las personas que tus permisos te permiten ver. Es seguimiento de lectura, no evaluación.</p></section>}
 </main></LocalizedContent>;
}
