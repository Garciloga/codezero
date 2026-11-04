import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOps,directory,nameOf} from '../../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../../lib/business-operations/i18n';
import {articleActions,articleFreshness} from '../../../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {Shell,Card,Hidden,Pill,Empty,base,s,fmtDate} from '../../ui';
import {Comments,Audit} from '../../blocks';
import {updateArticle,articleTransition} from '../../actions';

type Props={params:Promise<{organizationId:string;id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function ArticlePage({params,searchParams}:Props){
 const {organizationId,id}=await params;if(!isUuid(id))notFound();
 const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId,me=c.ctx.actorId;const sp=await searchParams;
 const [members,ar,others,tpls,versions,roles]=await Promise.all([directory(c),c.supabase.from('business_ops_articles').select('*').eq('id',id).eq('organization_id',org).maybeSingle(),
  c.supabase.from('business_ops_articles').select('id,title,status').eq('organization_id',org).neq('id',id).limit(300),
  c.supabase.from('business_ops_workflow_templates').select('id,name').eq('organization_id',org),
  c.supabase.from('business_ops_article_versions').select('version,title,edited_by,created_at').eq('article_id',id).order('version',{ascending:false}).limit(50),
  c.supabase.from('business_ops_critical_roles').select('id,name').eq('organization_id',org).contains('knowledge_article_ids',[id])]);
 const a=ar.data;if(!a)notFound();
 const back=`${base(org)}/knowledge/${id}`;
 const canEdit=c.lead||(a.owner_id===me&&['draft','in_review'].includes(a.status));
 const actions=articleActions(a,me,c.lead,c.admin);
 const related=(others.data??[]).filter(o=>a.related_article_ids.includes(o.id));
 const linked=(tpls.data??[]).filter(x=>a.workflow_template_ids.includes(x.id));
 return <Shell org={org} company={c.companyName} active="knowledge" t={t} title={a.title} search={sp}>
  <p><Link href={base(org)+'/knowledge'}>← {t('common.back')}</Link></p>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card id="doc">
     <div className={s.inline}><Pill value={a.status} t={t}/>{a.status==='published'&&<Pill value={articleFreshness(a)} t={t}/>}<span className={s.muted}>v{a.current_version} · {a.kind} · {a.department??'—'}{a.position_key?' · '+a.position_key:''} · {nameOf(members,a.owner_id)} · revisión {fmtDate(a.review_due_at,c.ctx.locale)}{a.approved_by?' · aprobado por '+nameOf(members,a.approved_by):''}</span></div>
     <div className={s.prose} style={{marginTop:12}}>{a.body||<em className={s.muted}>Sin contenido.</em>}</div>
    </Card>
    <Card title="Documentos relacionados y procesos vinculados" id="rel">
     {related.length||linked.length||roles.data?.length?<ul className={s.list}>
      {related.map(r=><li key={r.id}><Link href={`${base(org)}/knowledge/${r.id}`}>{r.title}</Link></li>)}
      {linked.map(r=><li key={r.id}>Proceso: <Link href={`${base(org)}/processes`}>{r.name}</Link></li>)}
      {(roles.data??[]).map(r=><li key={r.id}>Puesto crítico: <Link href={`${base(org)}/coverage`}>{r.name}</Link></li>)}
     </ul>:<Empty t={t}/>}
    </Card>
    {canEdit&&<Card title="Editar (genera nueva versión)" id="edit">
     <form className={s.form} action={updateArticle}><Hidden org={org} back={back} extra={{id}}/>
      <label>Título<input name="title" defaultValue={a.title} required minLength={3} maxLength={200}/></label>
      <label>Tipo<select name="kind" defaultValue={a.kind}><option value="procedure">Procedimiento operativo</option><option value="article">Artículo</option><option value="guide">Guía por puesto</option></select></label>
      <label>Departamento<input name="department" defaultValue={a.department??''} maxLength={80}/></label>
      <label>Clave de puesto<input name="position_key" defaultValue={a.position_key??''} pattern="[a-z0-9_-]{2,64}"/></label>
      <label>Contenido<textarea name="body" defaultValue={a.body} maxLength={60000} style={{minHeight:220}}/></label>
      <label>Fecha de revisión<input type="date" name="review_due_at" defaultValue={a.review_due_at??''}/></label>
      <label>Visibilidad<select name="visibility" defaultValue={a.visibility} disabled={!c.lead}><option value="organization">Toda la organización</option><option value="leads">Sólo líderes</option></select></label>
      {!c.lead&&<input type="hidden" name="visibility" value={a.visibility}/>}
      <label>Documentos relacionados<select name="related_article_ids" multiple defaultValue={a.related_article_ids} size={5}>{(others.data??[]).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
      <label>Procesos vinculados (plantillas)<select name="workflow_template_ids" multiple defaultValue={a.workflow_template_ids} size={4}>{(tpls.data??[]).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <button className={s.btn}>{t('common.save')}</button></form>
    </Card>}
   </div>
   <div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Aprobación editorial" id="flow">
     {actions.length?<div className={s.inline}>{actions.map(x=><form key={x} action={articleTransition}><Hidden org={org} back={back} extra={{id,status:x}}/><button className={`${s.btn} ${x==='archived'||x==='draft'?s.ghost:''}`}>{t('action.'+x)}</button></form>)}</div>:<p className={s.muted}>Sin acciones disponibles para tu rol.</p>}
    </Card>
    {versions.data&&versions.data.length>0&&<details className={s.card}><summary>Versiones ({versions.data.length})</summary><ul className={s.list}>{versions.data.map(v=><li key={v.version} className={s.row}><div><strong>v{v.version}</strong> · {v.title}<div className={s.muted}>{nameOf(members,v.edited_by)} · {fmtDate(v.created_at,c.ctx.locale)}</div></div></li>)}</ul></details>}
    <Comments c={c} type="article" id={id} members={members} back={back} t={t}/>
    <Audit c={c} resourceIds={[id]} members={members} t={t}/>
   </div>
  </div>
 </Shell>;
}
