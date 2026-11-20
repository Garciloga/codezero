import {requireTalent} from '../../../../lib/talent/server/authz';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {integrationEnabled} from '../../../../lib/talent/integration/policy';
import {networkEnvironmentEnabled} from '../../../../lib/talent/network/policy';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {SOURCE_KINDS,SOURCE_LABELS,LEGAL_BASES,PURPOSES,PURPOSE_LABELS,searchTalent,passiveRadar,rediscover,expiringConsents,hasConsent,dueReminders,validateQuery,type AuthorizedSource,type OutreachTask} from '../../../../lib/talent/network/index.ts';
import {loadCandidates,recordTalentAudit} from '../../../../lib/talent/network/server.ts';
import LocalizedContent from '../../../components/localization/server';
const grid={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:12} as const;
const BASIS_LABELS:Record<string,string>={consent:'Consentimiento',pre_contract:'Medidas precontractuales',legitimate_interest_reviewed:'Interés legítimo revisado por Legal'};
/** TALENT-03 · Sourcing, Talent Network y alianzas (solo staff). */
export default async function TalentSourcingPage({searchParams}:{searchParams:Promise<{result?:string;skills?:string;mode?:string;invite?:string;organization_id?:string}>}){
 if(!networkEnvironmentEnabled(process.env))notFound();
 const staff=await operationsStaff();if(!staff||staff.profile.role!=='owner')notFound();
 const {result,skills,mode,invite,organization_id:org}=await searchParams,admin=createAdminSupabase();
 let vacancies:{id:string;title:string}[]=[];
 if(org&&isUuid(org)&&integrationEnabled(process.env)){
  try{await requireTalent(org,'candidates.write','talent.network');const db=await createServerSupabase();
   const r=await db.from('talent_vacancies').select('id,title').eq('organization_id',org).eq('status','open').limit(100);
   if(!r.error)vacancies=r.data??[];
  }catch{notFound();}
 }

 const [pool,sources,tasks,partners]=await Promise.all([loadCandidates(admin),
  admin.from('talent_network_sources').select('*').order('created_at',{ascending:false}).limit(200),
  admin.from('talent_network_outreach_tasks').select('*').eq('status','pending').order('due_at').limit(200),
  admin.from('talent_network_partners').select('id,name,scopes,allowed_skills,active,expires_at').order('created_at',{ascending:false}).limit(100)]);
 if(sources.error||tasks.error||partners.error)throw Error('TALENT_DATA_UNAVAILABLE');
 const wanted=(skills??'').split(',').map(s=>s.trim()).filter(Boolean).slice(0,10);
 const valid=wanted.length?validateQuery({skills:wanted}):null;
 const hits=valid?.ok?(mode==='radar'?passiveRadar(pool,wanted):mode==='rediscovery'?rediscover(pool,wanted):searchTalent(pool,{skills:wanted,match:'any'})):[];
 if(valid?.ok)await recordTalentAudit(admin,{actor:staff.user.id,action:'search',subject:mode||'pool',detail:{skills:wanted.join(','),results:hits.length}});
 const reminders=dueReminders((tasks.data??[]) as OutreachTask[],pool);
 const expiring=expiringConsents(pool,30);
 const name=(id:string)=>pool.find(c=>c.id===id)?.display_name??'—';
 return <LocalizedContent><main className="wrap">
  <header className="gx-heading"><h1>Sourcing y Talent Network</h1></header>
  <p><Link prefetch={false} href="/admin">Administración</Link> · <Link prefetch={false} href="/admin/crm">CRM</Link></p>
  <p className="muted">Prospección humana con base legal y consentimiento. Sin scraping, sin contacto automático a terceros y sin reutilizar CV o assessment sin consentimiento específico. Toda búsqueda y cambio queda auditado.</p>
  {result&&<p role="status" aria-live="polite">{result==='saved'?'Cambios guardados.':result.startsWith('imported_')?(([c,m,r,s])=>`Importación verificada: ${c} nuevos, ${m} fusionados por contacto consentido, ${r} rechazados, ${s} en lista de supresión.`)(result.split('_').slice(1)):result==='four_eyes'?'La fuente debe aprobarla otra persona del equipo.':result==='invited'?'Invitación creada. Envíala tú mismo; no se envía automáticamente.':result.startsWith('blocked_')?'Acción bloqueada: no hay consentimiento vigente o el estado no lo permite.':'Revisa los datos o tus permisos.'}</p>}
  {invite&&<p className="card" role="note">Enlace de invitación (válido 14 días): <code style={{overflowWrap:'anywhere'}}>{'/talento/invitacion?token='+encodeURIComponent(invite)}</code></p>}
  <section style={grid} aria-label="Indicadores">
   <div className="card"><span className="muted">Personas en la red</span><div className="stat">{pool.length}</div></div>
   <div className="card"><span className="muted">Recordatorios vencidos</span><div className="stat">{reminders.length}</div></div>
   <div className="card"><span className="muted">Consentimientos por caducar (30 días)</span><div className="stat">{expiring.length}</div></div>
  </section>
  <section className="card" aria-labelledby="search-h"><h2 id="search-h">Búsqueda por skills</h2>
   <p className="muted">Solo skills. Edad, género, origen, salud y otros atributos protegidos no se capturan ni se pueden filtrar.</p>
   <form method="get" style={grid}>
    <label>Skills (separadas por coma)<input name="skills" defaultValue={skills} required maxLength={300} autoComplete="off"/></label>
    <label>Modo<select name="mode" defaultValue={mode??'pool'}><option value="pool">Talent Network</option><option value="radar">Passive Talent Radar</option><option value="rediscovery">Talent Rediscovery</option></select></label>
    <button className="btn">Buscar</button>
   </form>
   {valid&&!valid.ok&&<p role="alert">Filtro no permitido.</p>}
   {hits.length>0&&<ul style={{listStyle:'none',padding:0,display:'grid',gap:10}}>{hits.map(h=>{const c=pool.find(x=>x.id===h.id)!;return <li key={h.id} className="card" style={{minWidth:0}}>
    <strong translate="no">{h.display_name}</strong> · <span className="pill">{SOURCE_LABELS[h.source]}</span> · {h.score}% coincidencia
    <p className="muted" style={{overflowWrap:'anywhere'}}>{h.skills.join(', ')}</p>
    {'can_reuse_cv' in h&&<p className="muted">CV: {(h as {can_reuse_cv:boolean}).can_reuse_cv?'reutilizable':'requiere consentimiento'} · Assessment: {(h as unknown as {can_reuse_assessment:boolean}).can_reuse_assessment?'reutilizable':'requiere consentimiento'}</p>}
    {h.contactable?<form action="/api/admin/talent/sourcing" method="post" style={grid}><input type="hidden" name="action" value="outreach"/><input type="hidden" name="candidate_id" value={h.id}/>
     <label>Canal<select name="channel"><option value="email">Correo</option><option value="phone">Teléfono</option><option value="event">Evento</option><option value="referral_intro">Intro por referido</option></select></label>
     <label>Recordatorio<input type="datetime-local" name="due_at" required/></label>
     <label>Nota<input name="note" maxLength={1000}/></label>
     <button className="btn secondary" aria-label={`Planear seguimiento humano para ${h.display_name}`}>Planear seguimiento</button></form>:<p className="gds-empty-inline">Sin consentimiento de contacto vigente.</p>}
    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:8}}>
     {['prospect','candidate'].includes(c.status)&&hasConsent(c,'contact')&&vacancies.length>0&&<form action="/api/admin/talent/sourcing" method="post"><input type="hidden" name="action" value="invite"/><input type="hidden" name="candidate_id" value={h.id}/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="request_id" value={crypto.randomUUID()}/><label>Proceso privado autorizado<select name="vacancy_id" required>{vacancies.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label><button className="btn secondary">Invitar a evaluación privada</button></form>}
     <form action="/api/admin/talent/sourcing" method="post"><input type="hidden" name="action" value="revoke"/><input type="hidden" name="candidate_id" value={h.id}/>
      <label>Retirar permiso<select name="purpose" defaultValue="all"><option value="all">Todos</option>{PURPOSES.map(p=><option key={p} value={p}>{PURPOSE_LABELS[p]}</option>)}</select></label><button className="btn secondary">Retirar</button></form>
     <form action="/api/admin/talent/sourcing" method="post"><input type="hidden" name="action" value="suppress"/><input type="hidden" name="candidate_id" value={h.id}/><button className="btn secondary" aria-label={`Suprimir a ${h.display_name} y no volver a contactar`}>Suprimir</button></form>
    </div></li>;})}</ul>}
   {valid?.ok&&!hits.length&&<p className="gds-empty-inline">Sin coincidencias con consentimiento vigente.</p>}
  </section>
  <section className="card" aria-labelledby="rem-h"><h2 id="rem-h">Recordatorios de seguimiento</h2>
   {reminders.length?<ul>{reminders.map(t=><li key={t.id}><span translate="no">{name(t.candidate_id)}</span> · {t.channel} · {t.due_at.slice(0,16).replace('T',' ')} {t.blocked&&<strong>· bloqueado por consentimiento</strong>}
    <form action="/api/admin/talent/sourcing" method="post" style={{display:'inline'}}><input type="hidden" name="action" value="complete_task"/><input type="hidden" name="candidate_id" value={t.candidate_id}/><input type="hidden" name="task_id" value={t.id}/> <button className="btn secondary">Hecho</button></form></li>)}</ul>:<p className="gds-empty-inline">Sin recordatorios vencidos.</p>}
   {expiring.length>0&&<><h3>Consentimientos por caducar</h3><ul>{expiring.slice(0,20).map(e=><li key={e.candidate_id+e.purpose}><span translate="no">{name(e.candidate_id)}</span> · {PURPOSE_LABELS[e.purpose]} · {e.expires_at.slice(0,10)}</li>)}</ul><p className="muted">Pide la renovación personalmente; al caducar se deja de mostrar y contactar.</p></>}
  </section>
  <section className="card" aria-labelledby="src-h"><h2 id="src-h">Registro de fuentes y listas autorizadas</h2>
   <ul>{(sources.data as AuthorizedSource[]).map(s=><li key={s.id}><strong translate="no">{s.name}</strong> · {SOURCE_LABELS[s.kind]} · {BASIS_LABELS[s.legal_basis]} · vence {s.expires_at.slice(0,10)} · <span className="pill">{s.approved?'Aprobada':'Pendiente'}</span>
    {!s.approved&&<form action="/api/admin/talent/sourcing" method="post" style={{display:'inline'}}><input type="hidden" name="action" value="approve_source"/><input type="hidden" name="source_id" value={s.id}/> <button className="btn secondary">Aprobar (otra persona)</button></form>}</li>)}</ul>
   <form action="/api/admin/talent/sourcing" method="post" style={grid}><input type="hidden" name="action" value="register_source"/>
    <label>Nombre<input name="name" required minLength={2} maxLength={160}/></label>
    <label>Tipo<select name="kind">{SOURCE_KINDS.map(k=><option key={k} value={k}>{SOURCE_LABELS[k]}</option>)}</select></label>
    <label>Origen (cómo se obtuvo)<input name="origin" required maxLength={120} aria-describedby="origin-help"/></label>
    <label>Base legal<select name="legal_basis">{LEGAL_BASES.map(b=><option key={b} value={b}>{BASIS_LABELS[b]}</option>)}</select></label>
    <label>Evidencia<input name="evidence" required minLength={8} maxLength={500}/></label>
    <label>Vigencia hasta<input type="date" name="expires_at" required/></label>
    <small id="origin-help" className="muted">No se aceptan listas obtenidas por scraping, compradas o extraídas automáticamente.</small>
    <button className="btn">Registrar fuente</button>
   </form>
  </section>
  <section className="card" aria-labelledby="partner-h"><h2 id="partner-h">Talent Partner Network</h2>
   <p className="muted">Cada partner solo ve identificador y skills permitidas de personas que aceptaron compartirse, mientras su acuerdo esté vigente.</p>
   <ul>{(partners.data??[]).map(p=><li key={p.id}><strong translate="no">{p.name}</strong> · {(p.scopes as string[]).map(s=>PURPOSE_LABELS[s as keyof typeof PURPOSE_LABELS]??s).join(', ')} · skills: <span style={{overflowWrap:'anywhere'}}>{(p.allowed_skills as string[]).join(', ')}</span> · vence {String(p.expires_at).slice(0,10)} · <span className="pill">{p.active&&Date.parse(p.expires_at)>Date.now()?'Activo':'Inactivo'}</span>
    {p.active&&<form action="/api/admin/talent/sourcing" method="post" style={{display:'inline'}}><input type="hidden" name="action" value="deactivate_partner"/><input type="hidden" name="partner_id" value={p.id}/> <button className="btn secondary" aria-label={`Desactivar partner ${p.name}`}>Desactivar</button></form>}</li>)}</ul>
   <form action="/api/admin/talent/sourcing" method="post" className="talent-partner-form" style={grid}><input type="hidden" name="action" value="create_partner"/>
    <label>Nombre<input name="name" required minLength={2} maxLength={160}/></label>
    <label>Skills permitidas (coma)<input name="allowed_skills" required maxLength={600}/></label>
    <label>Vigencia hasta (máx. 2 años)<input type="date" name="expires_at" required/></label>
    <fieldset className="talent-partner-scopes"><legend>Finalidades</legend>{PURPOSES.map(p=><label key={p} className="talent-partner-scope"><input type="checkbox" name="scopes" value={p} defaultChecked={p==='share_with_partner'}/><span>{PURPOSE_LABELS[p]}</span></label>)}</fieldset>
    <button type="submit" className="btn">Alta de partner</button>
   </form>
  </section>
  <section className="card" aria-labelledby="imp-h"><h2 id="imp-h">Importación verificada</h2>
   <p className="muted">CSV con columnas: name, email, phone, skills (separadas por ;), consent_evidence, consent_purposes. Se deduplica por correo o teléfono consentido; filas sin evidencia de consentimiento se rechazan y los atributos protegidos se descartan.</p>
   <form action="/api/admin/talent/sourcing" method="post" style={{display:'grid',gap:10}}><input type="hidden" name="action" value="import"/>
    <label>Fuente aprobada<select name="source_id" required>{(sources.data as AuthorizedSource[]).filter(s=>s.approved).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>CSV<textarea name="csv" required rows={6} maxLength={500000} style={{width:'100%'}}/></label>
    <button className="btn">Verificar e importar</button>
   </form>
  </section>
 </main></LocalizedContent>;
}
