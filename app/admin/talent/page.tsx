import Link from 'next/link';
import {notFound} from 'next/navigation';
import {talentSession} from '../../../lib/talent/crm/server';
import {ACCOUNT_STATUSES,ACCOUNT_STATUS_LABELS,SERVICE_TIERS,SERVICE_TIER_LABELS,VACANCY_STATUSES,VACANCY_STATUS_LABELS,type AccountStatus,type ServiceTier,type VacancyStatus} from '../../../lib/talent/crm/contract';
import {can} from '../../../lib/talent/crm/domain';
import {ActionForm,Result,mxn} from './ui';

export const dynamic='force-dynamic';
type Search={result?:string;status?:string;q?:string;vstatus?:string;tier?:string;vq?:string};
/** talent-02 · owner workspace: leads, client accounts and vacancies across clients the actor may see. */
export default async function TalentHome({searchParams}:{searchParams:Promise<Search>}){
 const session=await talentSession();if(!session)notFound();
 const {crm,actor,adapter}=session,s=await searchParams;
 const status=(ACCOUNT_STATUSES as readonly string[]).includes(s.status??'')?s.status as AccountStatus:undefined;
 const vstatus=([...VACANCY_STATUSES,'active','all'] as string[]).includes(s.vstatus??'')?s.vstatus as VacancyStatus|'active'|'all':undefined;
 const tier=(SERVICE_TIERS as readonly string[]).includes(s.tier??'')?s.tier as ServiceTier:undefined;
 const [accounts,vacancies,allAccounts]=await Promise.all([crm.listAccounts({status,q:s.q}),crm.listVacancies({status:vstatus,tier,q:s.vq}),crm.listAccounts({includeArchived:true})]);
 const report=can(actor,'report.read')?await crm.report():null;
 const importable=can(actor,'account.create')?(await adapter.listImportable().catch(()=>[])).filter(l=>!allAccounts.some(a=>a.crm_ref===l.ref)):[];
 const nameOf=(id:string)=>allAccounts.find(a=>a.id===id)?.name??'—';
 return <main className="wrap talent">
  <h1>Talento: CRM de selección</h1>
  <p><Link prefetch={false} href="/admin">Administración</Link> · <Link prefetch={false} href="/admin/crm">CRM comercial</Link> · <span className="pill">Rol: {actor.role}</span></p>
  <Result code={s.result}/>
  {report&&<section className="grid grid4" aria-label="Reporte operativo">
   <div className="card"><span className="muted">Horas operativas</span><div className="stat">{report.total_hours}</div></div>
   <div className="card"><span className="muted">Costo operativo</span><div className="stat">{mxn(report.total_cost_cents)}</div></div>
   <div className="card"><span className="muted">Días promedio para cubrir</span><div className="stat">{report.avg_days_to_fill??'—'}</div></div>
   <div className="card"><span className="muted">Incumplimientos de SLA</span><div className="stat">{report.sla_breaches}</div></div>
  </section>}
  <section className="card"><h2>Leads y cuentas</h2>
   <form method="get" className="grid grid3" aria-label="Filtrar cuentas">
    <label>Estado<select name="status" defaultValue={status??''}><option value="">Activos</option>{ACCOUNT_STATUSES.map(x=><option key={x} value={x}>{ACCOUNT_STATUS_LABELS[x]}</option>)}</select></label>
    <label>Buscar<input name="q" defaultValue={s.q??''} maxLength={80}/></label>
    <button className="btn secondary">Filtrar</button>
   </form>
   <table><thead><tr><th>Cuenta</th><th>Estado</th><th>Industria</th><th>CRM</th></tr></thead><tbody>
    {accounts.map(a=><tr key={a.id}><td><Link prefetch={false} href={'/admin/talent/'+a.id}>{a.name}</Link></td><td>{ACCOUNT_STATUS_LABELS[a.status]}</td><td>{a.industry??'—'}</td><td>{a.crm_ref?'Vinculada':'—'}</td></tr>)}
   </tbody></table>
   {!accounts.length&&<p className="muted">Sin cuentas con estos filtros.</p>}
  </section>
  {can(actor,'account.create')&&<section className="card"><h2>Nuevo lead</h2>
   <ActionForm action="create_account" returnTo="/admin/talent" className="grid grid2" label="Nuevo lead">
    <label>Empresa<input name="name" required minLength={2} maxLength={160}/></label>
    <label>Industria<input name="industry" maxLength={80}/></label>
    <label>Tamaño<input name="size_band" maxLength={40} placeholder="50-200"/></label>
    <label>Notas<textarea name="notes" maxLength={1000}/></label>
    <button className="btn">Crear lead</button>
   </ActionForm>
   {importable.length>0&&<ActionForm action="import_crm" returnTo="/admin/talent" className="grid grid2" label="Importar del CRM">
    <label>Importar del CRM comercial<select name="crm_ref">{importable.map(l=><option key={l.ref} value={l.ref}>{l.name} · {l.stage}</option>)}</select></label>
    <button className="btn secondary">Importar como lead</button>
   </ActionForm>}
  </section>}
  <section className="card"><h2>Vacantes</h2>
   <form method="get" className="grid grid4" aria-label="Filtrar vacantes">
    <label>Estado<select name="vstatus" defaultValue={vstatus??''}><option value="">Todas (sin archivadas)</option><option value="active">Activas</option><option value="all">Incluir archivadas</option>{VACANCY_STATUSES.map(x=><option key={x} value={x}>{VACANCY_STATUS_LABELS[x]}</option>)}</select></label>
    <label>Servicio<select name="tier" defaultValue={tier??''}><option value="">Todos</option>{SERVICE_TIERS.map(x=><option key={x} value={x}>{SERVICE_TIER_LABELS[x]}</option>)}</select></label>
    <label>Buscar<input name="vq" defaultValue={s.vq??''} maxLength={80}/></label>
    <button className="btn secondary">Filtrar</button>
   </form>
   <table><thead><tr><th>Vacante</th><th>Cliente</th><th>Estado</th><th>Presupuesto</th></tr></thead><tbody>
    {vacancies.map(v=><tr key={v.id}><td><Link prefetch={false} href={`/admin/talent/${v.account_id}/vacantes/${v.id}`}>{v.title}</Link>{v.exclusive&&<span className="pill"> Exclusiva</span>}</td><td>{nameOf(v.account_id)}</td><td>{VACANCY_STATUS_LABELS[v.status]}</td><td>{mxn(v.budget_min_cents)} – {mxn(v.budget_max_cents)}</td></tr>)}
   </tbody></table>
   {!vacancies.length&&<p className="muted">Sin vacantes con estos filtros.</p>}
  </section>
 </main>;
}
