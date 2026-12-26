import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {academyEditor,activityHref} from '../../../../lib/company-academy-server';
import {groupBySection,itemsForMember} from '../../../../lib/company-academy';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {localeContext} from '../../../../lib/localization/server';
import { Button } from "../../../ui";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
export const dynamic='force-dynamic';

/** B3.3 · Academia privada: solo personas activas de la organización (RLS), filtrada por su puesto. */
export default async function CompanyAcademy({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{progress?:string}>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const [membership,company,academy,items,editor]=await Promise.all([
  session.supabase.from('organization_memberships').select('learning_position_key,member_kind').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle(),
  session.supabase.from('organizations').select('name,logo_version,cover_version').eq('id',org).eq('active',true).maybeSingle(),
  session.supabase.from('organization_academies').select('title,welcome,accent,published').eq('organization_id',org).maybeSingle(),
  session.supabase.from('organization_academy_items').select('id,section,kind,activity_id,title,body,url,positions,audience,position').eq('organization_id',org).order('position'),
  academyEditor(org),
 ]);
 if(membership.error||!membership.data||company.error||!company.data||academy.error||items.error)notFound();
 const visible=itemsForMember((items.data??[]) as {id:string;section:string;kind:string;activity_id:number|null;title:string;body:string|null;url:string|null;positions:string[];audience:string}[],membership.data.learning_position_key,membership.data.member_kind==='partner'?'partner':'employee');
 const advanced=growthAdvancedEnabled()&&academy.data?.published===true;
 const marked=advanced?await session.supabase.from('suite_academy_read_progress')
  .select('item_id').eq('organization_id',org).eq('user_id',session.user.id).limit(250):null;
 if(marked?.error)throw Error('ACADEMY_PROGRESS_UNAVAILABLE');
 const viewed=new Set((marked?.data??[]).map(x=>x.item_id));
 const progress=visible.length?Math.round(100*visible.filter(x=>viewed.has(x.id)).length/visible.length):0;
 const {locale}=await localeContext(),q=await searchParams;
 const t={
 es:{read:'Leído',unread:'Marcar como leído',undo:'Marcar como pendiente',progress:'Mi avance de lectura',note:'Es un registro personal de lectura, no una evaluación de competencias ni certificación.',saved:'Se actualizó tu avance.'},
 en:{read:'Read',unread:'Mark as read',undo:'Mark as pending',progress:'My reading progress',note:'A personal reading acknowledgement, not a competence rating or certification.',saved:'Reading progress updated.'},
 pt:{read:'Lido',unread:'Marcar como lido',undo:'Marcar como pendente',progress:'Meu progresso de leitura',note:'Registro pessoal de leitura, não avaliação de competências nem certificação.',saved:'Progresso atualizado.'},
 fr:{read:'Lu',unread:'Marquer comme lu',undo:'Marquer en attente',progress:'Ma progression de lecture',note:'Un suivi personnel de lecture, pas une évaluation de compétences ni une certification.',saved:'Progression mise à jour.'}
 }[locale];
 const ids=visible.filter(i=>i.activity_id).map(i=>i.activity_id!);
 const catalog=ids.length?(await session.supabase.from('learning_activity_catalog').select('id,title,content_key').in('id',ids)).data??[]:[];
 const byId=new Map(catalog.map(c=>[c.id,c]));
 const style=academy.data?.accent?{['--company-accent' as string]:academy.data.accent}:undefined;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance company-academy" data-hz-clean="secciones" style={style}>
  {company.data.cover_version&&<img src={`/api/company/${org}/brand?kind=cover&v=${company.data.cover_version}`} alt="" decoding="async" className="team-academy-cover"/>}
  <div className="team-academy-brand">{company.data.logo_version&&<img src={`/api/company/${org}/brand?kind=logo&v=${company.data.logo_version}`} alt={company.data.name} width={64} height={64} decoding="async" className="team-academy-logo"/>}<span className="pill">{company.data.name} · con Garciloga</span>{membership.data.member_kind==='partner'&&<span className="pill">Academia de partners</span>}</div>
  {advanced&&<section className="card" aria-label={t.progress}>
   <h2>{t.progress}: {visible.filter(i=>viewed.has(i.id)).length}/{visible.length} · {progress}%</h2>
   <progress max={visible.length||1} value={visible.filter(i=>viewed.has(i.id)).length}/>
   <p className="muted">{t.note}</p>
   {q.progress&&<p role="status">{t.saved}</p>}
  </section>}
  {academy.data?<><header className="gx-heading"><h1>{academy.data.title}</h1><p className="team-pre">{academy.data.welcome}</p></header>
   {groupBySection(visible).map(([section,list])=><section className="card" key={section}><h2>{section}</h2><ul className="team-item-list">{list.map(i=><li key={i.id}>
    {i.kind==='activity'?<><Link prefetch={false} href={activityHref(org,byId.get(i.activity_id!)?.content_key??'')}>{byId.get(i.activity_id!)?.title??'Actividad del catálogo'}</Link> <span className="pill">Actividad Garciloga</span></>
     :i.kind==='resource'?<><a href={i.url!} target="_blank" rel="noopener noreferrer">{i.title}</a> <span className="pill">Recurso de la empresa</span>{i.body&&<p className="muted">{i.body}</p>}</>
     :<><strong>{i.title}</strong><p className="team-pre">{i.body}</p></>}
    {advanced&&<form method="post" action="/api/teams/academy/progress" className="team-inline-form">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="item_id" value={i.id}/>
     <Button variant="secondary" type="submit" name="action" value={viewed.has(i.id)?'unmark':'mark'}>
      {viewed.has(i.id)?t.undo:t.unread}
     </Button>{viewed.has(i.id)&&<> <span className="pill">{t.read}</span></>}
    </form>}
   </li>)}</ul></section>)}
   {!visible.length&&<p>Tu empresa aún no agregó contenido para tu puesto.</p>}</>
  :<><header className="gx-heading"><h1>Academia de {company.data.name}</h1><p>{editor?'Tu academia todavía no está publicada. Puedes prepararla y publicarla cuando esté lista.':'Tu empresa todavía no publica su academia.'}</p></header></>}
  <div className="gds-app-actions">{editor&&<Link className="btn" href={`/teams/${org}/academy/edit`}>Editar academia</Link>}{process.env.GARCILOGA_COMPANY_COURSES==='1'&&<Link className="btn" href={`/teams/${org}/company-courses`}>Cursos de la empresa</Link>}<Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
