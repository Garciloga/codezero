import Link from 'next/link';
import {requireOps,directory,nameOf} from '../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {coverageRisks,riskScore,riskLevel} from '../../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Hidden,MemberSelect,Empty,Pill,base,s,fmtDate} from '../ui';
import {saveCriticalRole,deleteCriticalRole,recordAbsence,deleteAbsence,evaluateCoverage} from '../actions';

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const RISK:Record<string,string>={no_backup:'Sin suplente designado',all_absent:'Titular y suplentes ausentes hoy',no_plan:'Sin plan de sustitución',no_knowledge:'Sin conocimiento documentado'};
export default async function CoveragePage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;
 const sp=await searchParams;const editId=typeof sp.edit==='string'?sp.edit:null;
 const [members,rr,ab,arts]=await Promise.all([directory(c),c.supabase.from('business_ops_critical_roles').select('*').eq('organization_id',org).order('name'),
  c.supabase.from('business_ops_absences').select('id,user_id,starts_on,ends_on,kind,created_by').eq('organization_id',org).gte('ends_on',new Date(Date.now()-30*86400000).toISOString().slice(0,10)).order('starts_on'),
  c.supabase.from('business_ops_articles').select('id,title').eq('organization_id',org).eq('status','published').limit(300)]);
 const roles=rr.data??[];const absences=ab.data??[];const back=base(org)+'/coverage';
 const evaluated=roles.map(r=>{const risks=coverageRisks(r,{absences});const score=riskScore(r,risks);return {r,risks,score,level:riskLevel(score)};}).sort((a,b)=>b.score-a.score);
 const editing=roles.find(r=>r.id===editId);
 const RoleForm=({role}:{role?:typeof roles[number]})=><form className={s.form} action={saveCriticalRole}><Hidden org={org} back={back} extra={role?{id:role.id}:{}}/>
  <label>Puesto crítico<input name="name" defaultValue={role?.name} required minLength={2} maxLength={120}/></label>
  <label>Departamento<input name="department" defaultValue={role?.department??''} maxLength={80}/></label>
  <label>Clave de puesto<input name="position_key" defaultValue={role?.position_key??''} pattern="[a-z0-9_-]{2,64}"/></label>
  <label>Criticidad<select name="criticality" defaultValue={role?.criticality??'medium'}><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select></label>
  <MemberSelect name="holder_id" members={members} label="Titular" value={role?.holder_id} t={t}/>
  <label>Suplentes designados<select name="backup_ids" multiple size={4} defaultValue={role?.backup_ids??[]}>{members.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
  <label>Competencias requeridas (separadas por coma)<input name="competencies" defaultValue={(role?.competencies??[]).join(', ')}/></label>
  <label>Procesos que cubre (separados por coma)<input name="processes" defaultValue={(role?.processes??[]).join(', ')}/></label>
  <label>Plan de sustitución<textarea name="substitution_plan" defaultValue={role?.substitution_plan??''} maxLength={4000}/></label>
  <label>Conocimiento documentado<select name="knowledge_article_ids" multiple size={4} defaultValue={role?.knowledge_article_ids??[]}>{(arts.data??[]).map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
  <button className={s.btn}>{t('common.save')}</button></form>;
 return <Shell org={org} company={c.companyName} active="coverage" t={t} title="Garciloga Coverage" search={sp}>
  <p className={s.muted} role="note">{t('coverage.disclaimer')}</p>
  {rr.error&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}>
   <Kpi value={roles.length} label="Puestos críticos mapeados"/><Kpi value={evaluated.filter(e=>e.risks.includes('no_backup')).length} label="Procesos sin respaldo"/>
   <Kpi value={evaluated.filter(e=>e.level==='high').length} label="Riesgo alto"/><Kpi value={absences.filter(a=>a.starts_on<=new Date().toISOString().slice(0,10)&&a.ends_on>=new Date().toISOString().slice(0,10)).length} label="Ausencias hoy (registradas)"/>
  </div>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card title="Dashboard de riesgos operativos" id="risk">
     {evaluated.length?<div className={s.tableWrap}><table className={s.table}><thead><tr><th>Puesto</th><th>Titular</th><th>Suplentes</th><th>Competencias</th><th>Riesgos</th><th>Nivel</th>{c.lead&&<th>{t('common.actions')}</th>}</tr></thead><tbody>
      {evaluated.map(({r,risks,level})=><tr key={r.id}><td><strong>{r.name}</strong><div className={s.muted}>{r.department??''} · {r.criticality}</div></td><td>{nameOf(members,r.holder_id)}</td><td>{r.backup_ids.map((b:string)=>nameOf(members,b)).join(', ')||'—'}</td><td>{r.competencies.join(', ')||'—'}</td>
       <td>{risks.length?<ul style={{margin:0,paddingLeft:16}}>{risks.map(k=><li key={k}>{RISK[k]}</li>)}</ul>:'—'}</td><td><Pill value={level} t={(k)=>({'status.high':'Alto','status.medium':'Medio','status.low':'Bajo','status.none':'Cubierto'} as Record<string,string>)[k]??k}/></td>
       {c.lead&&<td><div className={s.inline}><Link href={`${back}?edit=${r.id}#edit`}>Editar</Link>
        {r.holder_id&&r.backup_ids[0]&&<Link href={`${base(org)}/handoff?from=${r.holder_id}&to=${r.backup_ids[0]}#new`}>Transferir conocimiento</Link>}
        <form action={deleteCriticalRole}><Hidden org={org} back={back} extra={{id:r.id}}/><button className={`${s.btn} ${s.danger}`} aria-label={'Eliminar '+r.name}>✕</button></form></div></td>}</tr>)}
     </tbody></table></div>:<Empty t={t}/>}
     {c.lead&&<form action={evaluateCoverage} style={{marginTop:12}}><Hidden org={org} back={back}/><button className={s.btn}>Registrar alertas de continuidad</button></form>}
     <p style={{marginTop:12}}><a href={`/api/business/operations/${org}/reports?module=coverage`}>{t('common.report')}</a></p>
    </Card>
    <Card title="Ausencias registradas" id="abs">
     <p className={s.muted}>Este módulo de continuidad registra únicamente fechas y tipo operativo. No captura ni muestra diagnósticos, incapacidades o notas médicas; las solicitudes de salud deben gestionarse por un canal privado de RR. HH.</p>
     {absences.length?<ul className={s.list}>{absences.map(a=><li key={a.id} className={s.row}><div><strong>{nameOf(members,a.user_id)}</strong><div className={s.muted}>{fmtDate(a.starts_on,c.ctx.locale)} – {fmtDate(a.ends_on,c.ctx.locale)} · {a.kind}</div></div>
      {(c.lead||a.created_by===c.ctx.actorId)&&<form action={deleteAbsence}><Hidden org={org} back={back} extra={{id:a.id}}/><button className={`${s.btn} ${s.ghost}`}>Eliminar</button></form>}</li>)}</ul>:<Empty t={t}/>}
     <form className={s.form} action={recordAbsence} style={{marginTop:12}}><Hidden org={org} back={back}/>
      {c.lead?<MemberSelect name="user_id" members={members} label="Persona" value={c.ctx.actorId} optional={false} t={t}/>:<input type="hidden" name="user_id" value={c.ctx.actorId}/>}
      <div className={s.inline}><label>Desde<input type="date" name="starts_on" required/></label><label>Hasta<input type="date" name="ends_on" required/></label></div>
      <label>Tipo<select name="kind" defaultValue="planned"><option value="planned">Planeada</option><option value="unplanned">No planeada</option><option value="training">Capacitación</option><option value="other">Otra</option></select></label>
      <button className={s.btn}>Registrar ausencia</button></form>
    </Card>
   </div>
   {c.lead&&<div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title={editing?'Editar puesto crítico':'Mapear puesto crítico'} id="edit">{editing?<RoleForm key={editing.id} role={editing}/>:<RoleForm/>}</Card>
    <p className={s.muted}>Última revisión: {roles.length?fmtDate(roles.map(r=>r.last_reviewed_at).filter(Boolean).sort().at(-1),c.ctx.locale):'—'}</p>
   </div>}
  </div>
 </Shell>;
}
