import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {totalMinutes} from '../../../../lib/course-editorial';
import {PLAYBOOK_STATES,playbookProgress,playbooksEnabled,type PlaybookState} from '../../../../lib/company-playbooks';
import {playbookContext} from '../../../../lib/company-playbooks-server';
export const dynamic='force-dynamic';

/** Playbooks propios: procesos de la empresa convertidos en rutas paso a paso para su equipo. */
export default async function Playbooks({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!playbooksEnabled())notFound();
 const c=await playbookContext(org);if(!c)redirect('/dashboard');
 const q=await searchParams,published=c.playbooks.filter(p=>p.state==='published');
 const reads=published.length?await c.supabase.from('organization_playbook_reads').select('playbook_id,version,module_index,lesson_index').eq('user_id',c.user.id).in('playbook_id',published.map(p=>p.id)):null;
 return <LocalizedContent><main className="wrap playbooks"><header className="gx-heading"><p className="gx-eyebrow">{c.organization.name}</p><h1>Playbooks de la empresa</h1></header>
  <p>Los procesos propios de tu organización, explicados paso a paso. Marcar un paso como leído no evalúa tu desempeño ni certifica competencias.</p>
  {q.done==='archive'&&<p role="status">Playbook archivado.</p>}
  {reads?.error&&<p role="alert">No pudimos cargar tu avance.</p>}
  {c.editor&&<p><Link prefetch={false} className="btn" href={`/teams/${org}/playbooks/new`}>Nuevo playbook</Link></p>}
  {!c.playbooks.length&&<p className="playbooks-empty">{c.editor?'Todavía no hay playbooks. Crea el primero con un proceso de tu equipo.':'Tu organización todavía no publica playbooks.'}</p>}
  <div className="grid grid2 playbooks-list">{c.playbooks.map(p=>{
   const pr=p.content&&p.state==='published'?playbookProgress(p.content,p.version,(reads?.data??[]).filter(r=>r.playbook_id===p.id).map(r=>({version:r.version,module:r.module_index,lesson:r.lesson_index}))):null;
   return <article className="card playbook-card" key={p.id} data-state={p.state}>
    {c.editor&&<span className="pill">{PLAYBOOK_STATES[p.state as PlaybookState]}{p.version?' · versión '+p.version:''}</span>}
    <h2>{p.content?.title??'Contenido no válido'}</h2>{p.content&&<><p className="muted">{p.content.audience}</p><p>{p.content.summary}</p><p className="playbook-meta">{p.content.modules.length} módulos · {totalMinutes(p.content)} min</p></>}
    {pr&&<p className="playbook-progress" data-percent={pr.percent}><progress max={100} value={pr.percent} aria-label={'Avance de '+(p.content?.title??'playbook')}/> {pr.read} de {pr.total} pasos leídos</p>}
    <Link prefetch={false} className="btn secondary" href={`/teams/${org}/playbooks/${p.id}`}>{p.state==='published'?'Abrir':'Revisar borrador'}</Link>
   </article>;})}</div>
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
