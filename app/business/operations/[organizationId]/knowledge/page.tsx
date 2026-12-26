import Link from 'next/link';
import {requireOps,directory,nameOf} from '../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {articleFreshness,searchTerms} from '../../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Hidden,Empty,Pill,base,s,fmtDate} from '../ui';
import {createArticle} from '../actions';
import NaraCompanyKnowledge from '../../../../components/nara-company-knowledge';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const NARA_COPY=['intro','question','placeholder','ask','loading','sources','stale','none','sensitive','rate','error','privacy','openArticle'] as const;
export default async function KnowledgePage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;
 const sp=await searchParams;const q=typeof sp.q==='string'?sp.q.slice(0,200):'';const dept=typeof sp.department==='string'?sp.department.slice(0,80):'';const kind=typeof sp.kind==='string'?sp.kind:'';
 let query=c.supabase.from('business_ops_articles').select('id,title,kind,department,position_key,status,visibility,owner_id,review_due_at,current_version,updated_at').eq('organization_id',org).order('updated_at',{ascending:false}).limit(300);
 const terms=searchTerms(q);if(terms.length)query=query.textSearch('search',terms.map(w=>w+':*').join(' & '),{config:'simple'});
 if(dept)query=query.eq('department',dept);if(['procedure','article','guide'].includes(kind))query=query.eq('kind',kind);
 const [members,res,all]=await Promise.all([directory(c),query,c.supabase.from('business_ops_articles').select('department,status,review_due_at').eq('organization_id',org).limit(2000)]);
 const rows=res.data??[];const depts=[...new Set((all.data??[]).map(a=>a.department).filter(Boolean))] as string[];
 const back=base(org)+'/knowledge';
 return <Shell org={org} company={c.companyName} active="knowledge" t={t} title="Garciloga Knowledge" search={sp}>
  {res.error&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}>
   <Kpi value={(all.data??[]).filter(a=>a.status==='published').length} label={t('status.published')}/>
   <Kpi value={(all.data??[]).filter(a=>a.status==='in_review').length} label={t('status.in_review')}/>
   <Kpi value={(all.data??[]).filter(a=>articleFreshness(a)==='stale').length} label="Contenido obsoleto (revisión vencida)"/>
  </div>
  {process.env.GARCILOGA_NARA_ENABLED==='1'&&<Card title={t('nara.title')} id="nara"><NaraCompanyKnowledge organizationId={org} copy={Object.fromEntries(NARA_COPY.map(k=>[k,t('nara.'+k)])) as Record<typeof NARA_COPY[number],string>}/></Card>}
  <div className={s.two}>
   <Card title="Biblioteca" id="lib">
    <form className={`${s.form}`} role="search" method="get">
     <div className={s.inline}><input className={s.input} name="q" defaultValue={q} placeholder="Buscar procedimientos, guías…" aria-label={t('common.search')} style={{flex:'1 1 220px'}}/>
      <select className={s.input} name="department" defaultValue={dept} aria-label="Departamento" style={{width:'auto'}}><option value="">Todos los departamentos</option>{depts.map(d=><option key={d}>{d}</option>)}</select>
      <Select label="Tipo" labelHidden name="kind" defaultValue={kind} options={[{ id: "", label: "Todos" }, { id: "procedure", label: "Procedimiento" }, { id: "article", label: "Artículo" }, { id: "guide", label: "Guía por puesto" }]} />
      <Button type="submit">{t('common.search')}</Button></div>
    </form>
    {rows.length?<ul className={s.list} style={{marginTop:12}}>{rows.map(a=>{const f=articleFreshness(a);return <li key={a.id} className={s.row}>
     <div><Link href={`${back}/${a.id}`}>{a.title}</Link><div className={s.muted}>{a.kind} · {a.department??'—'}{a.position_key?' · '+a.position_key:''} · v{a.current_version} · {nameOf(members,a.owner_id)} · revisión {fmtDate(a.review_due_at,c.ctx.locale)}{a.visibility==='leads'?' · sólo líderes':''}</div></div>
     <div className={s.inline}><Pill value={a.status} t={t}/>{a.status==='published'&&<Pill value={f} t={t}/>}</div></li>;})}</ul>:<Empty t={t}/>}
   </Card>
   <Card title="Nuevo documento" id="new">
    <form className={s.form} action={createArticle}><Hidden org={org} back={back}/>
     <TextField label="Título" name="title" maxLength={200} minLength={3} isRequired />
     <Select label="Tipo" name="kind" defaultValue="procedure" options={[{ id: "procedure", label: "Procedimiento operativo" }, { id: "article", label: "Artículo" }, { id: "guide", label: "Guía por puesto" }]} />
     <TextField label="Departamento" name="department" maxLength={80} /><datalist id="depts">{depts.map(d=><option key={d} value={d}/>)}</datalist>
     <TextField label="Clave de puesto (opcional)" name="position_key" placeholder="customer_support" />
     <TextArea label="Contenido" name="body" maxLength={60000} />
     <DatePicker label="Fecha de revisión" name="review_due_at" />
     {c.lead&&<Select label="Visibilidad" name="visibility" defaultValue="organization" options={[{ id: "organization", label: "Toda la organización" }, { id: "leads", label: "Sólo líderes" }]} />}
     <Button type="submit">{t('common.create')}</Button>
     <p className={s.muted}>Todo documento nace como borrador y requiere aprobación editorial de un líder distinto del autor.</p>
    </form>
   </Card>
  </div>
 </Shell>;
}
