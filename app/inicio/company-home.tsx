import Link from 'next/link';
import DashboardPurpose from '../components/dashboard-purpose';
import LocalizedContent from '../components/localization/server';
import EnterpriseHomePersonalizer from '../components/enterprise-home-personalizer';
import {progressByGroup, returnSummary} from '../../lib/home-dashboard';
import type {TeamPerson} from './manager-home';

export type CompanyHomeData = {
  greeting: string;
  name: string;
  organizationName: string;
  base: string;
  isOwner: boolean;
  people: TeamPerson[];
  contract: {seat_limit: number; plan_name: string | null; valid_until: string | null} | null;
  contractState: 'active' | 'inactive' | 'unavailable';
  activeMembers?:number;
};

function dateLabel(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('es-MX', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City'}).format(d);
}

export default function CompanyHome({data,evidence,management,unavailable=false,translate=(s:string)=>s}: {data: CompanyHomeData;evidence?:React.ReactNode;management?:React.ReactNode;unavailable?:boolean;translate?:(s:string)=>string}) {
  if(unavailable)return <LocalizedContent><section className="inicio-hero"><h1>Empresa</h1><p>No pudimos cargar todas las métricas de la empresa.</p></section>{evidence}</LocalizedContent>;
  const report = returnSummary(data.people.map(p=>({...p,competencies:p.competencies.map(c=>({...c,name:translate(c.name)}))})));
  const groups = progressByGroup(data.people);
  const used = data.activeMembers??data.people.length;
  const limit = data.contract?.seat_limit ?? null;
  const seatPct = limit ? Math.min(100, Math.round((used / limit) * 100)) : null;
  const renews = dateLabel(data.contract?.valid_until ?? null);
  const top = report.competencies.slice(0, 6);

  return (
    <LocalizedContent>
      <EnterpriseHomePersonalizer view="company" organizationId={data.base}>
      <section className="inicio-hero" aria-label="Resumen de la empresa">
        <div className="inicio-hero-main">
          <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
            <p className="inicio-eyebrow"><span translate="no">{data.organizationName}</span> · Desarrollo e inteligencia de competencias</p>
            <h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
            <p className="inicio-hero-lead">{used === 1 ? `1 persona activa · ${report.completed} de ${report.total} actividades completas.` : `${used} personas activas · ${report.completed} de ${report.total} actividades completas.`}</p>
          </div>
          <div className="inicio-chips">
            <Link prefetch={false} className="inicio-btn" href={data.base + '/invite'}>Invitar personas</Link>
            <Link prefetch={false} className="inicio-btn ghost" href={data.base + '/monthly'}>Exportar reporte</Link>
          </div>
        </div>
        <div className="inicio-next">
          <span className="inicio-next-label">Licencias</span>
          {data.contractState === 'unavailable' ? (
            <>
              <h2>Licencias no disponibles</h2>
              <p className="inicio-muted" role="status">No pudimos consultar las licencias de esta empresa. Intenta de nuevo más tarde.</p>
            </>
          ) : limit ? (
            <>
              <h2>{`${used} de ${limit} en uso`}</h2>
              <div className="inicio-bar" role="progressbar" aria-label={`${used} de ${limit} licencias en uso`} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used,limit)}><i style={{width: `${seatPct}%`}}/></div>
              <p className="inicio-muted">{data.contract?.plan_name ?? 'Plan de equipo'}{renews ? ` · vigente hasta el ${renews}` : ''}</p>
            </>
          ) : (
            <>
              <h2>{used} {used === 1 ? 'persona' : 'personas'}</h2>
              <p className="inicio-muted">No hay un contrato de licencias activo para esta empresa.</p>
            </>
          )}
          {data.isOwner && <Link prefetch={false} className="inicio-btn ghost" href={data.base + '/billing'}>Facturación y licencias</Link>}
        </div>
      </section>

      <div className="inicio-kpis">
        <div className="inicio-kpi"><span className="inicio-kpi-label">Avance promedio</span><span className="inicio-kpi-value">{report.average === null ? '—' : `${report.average}%`}</span><span className="inicio-kpi-note">{report.peopleWithAssignments} con formación asignada</span></div>
        <div className="inicio-kpi"><span className="inicio-kpi-label">Actividades completas</span><span className="inicio-kpi-value">{report.completed}</span><span className="inicio-kpi-note">{`de ${report.total} asignadas`}</span></div>
        <div className="inicio-kpi"><span className="inicio-kpi-label">Competencias medidas</span><span className="inicio-kpi-value">{report.competencies.length}</span><span className="inicio-kpi-note">con al menos una calificación</span></div>
        <div className="inicio-kpi accent"><span className="inicio-kpi-label">Participación</span><span className="inicio-kpi-value">{report.peopleWithAssignments}/{data.people.length}</span><span className="inicio-kpi-note">con formación asignada</span></div>
      </div>

      <DashboardPurpose audience="company"/>
      {management}
      {evidence}
      <div className="inicio-row">
        <section className="inicio-card wide gx-enterprise-role-progress" aria-labelledby="puestos-title">
          <h2 id="puestos-title">Avance por puesto</h2>
          {groups.length ? groups.map(g => (
            <div className="inicio-meter" key={g.name}>
              <div className="inicio-stack"><span style={{fontWeight: 700}}>{g.name}</span><small>{g.people} {g.people === 1 ? 'persona' : 'personas'}</small></div>
              {g.percent === null
                ? <span className="inicio-meter-unknown">Avance pendiente de medición</span>
                : <div className={`inicio-bar ${g.percent < 40 ? 'bad' : ''}`} role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.percent}><i style={{width: `${g.percent}%`}}/></div>}
              <b>{g.percent === null ? '—' : `${g.percent}%`}</b>
            </div>
          )) : <p className="inicio-empty">Todavía no hay personas en la empresa.</p>}
        </section>
        <section className="inicio-card gx-enterprise-quick-links" aria-labelledby="atajos-title">
          <h2 id="atajos-title">Accesos rápidos</h2>
          <ul className="inicio-list">
            <li><Link prefetch={false} className="inicio-stack" href={data.base + '/people'}><span style={{fontWeight: 600}}>Personas</span><small>Directorio y avance individual</small></Link></li>
            <li><Link prefetch={false} className="inicio-stack" href={data.base + '/skills'}><span style={{fontWeight: 600}}>Fortalezas y áreas de mejora</span><small>Competencias del equipo</small></Link></li>
            <li><Link prefetch={false} className="inicio-stack" href={data.base + '/organization'}><span style={{fontWeight: 600}}>Inteligencia empresarial</span><small>Fortalezas verificadas, desarrollo y evidencia</small></Link></li>
            <li><Link prefetch={false} className="inicio-stack" href={data.base + '/modules'}><span style={{fontWeight: 600}}>Módulos</span><small>Lo que incluye su plan</small></Link></li>
            <li><Link prefetch={false} className="inicio-stack" href={data.base + '/permissions'}><span style={{fontWeight: 600}}>Puestos y permisos</span><small>Quién ve y asigna qué</small></Link></li>
          </ul>
        </section>
      </div>

      <section className="inicio-card gx-enterprise-impact" aria-labelledby="retorno-title" style={{gap: 22}}>
        <div className="inicio-card-head">
          <div className="inicio-stack">
            <span className="inicio-next-label">Evolución del aprendizaje</span>
            <h2 id="retorno-title" style={{fontSize: 28}}>Qué está desarrollando tu empresa con la formación</h2>
          </div>
          <div className="inicio-chips">
            <Link prefetch={false} className="inicio-btn" href={data.base + '/monthly'}>Descargar reporte</Link>
          </div>
        </div>
        <div className="inicio-row">
          <div className="wide" style={{display: 'flex', flexDirection: 'column', gap: 14}}>
            <h3 style={{fontSize: 16, fontFamily: 'inherit'}}>Calificación promedio por competencia</h3>
            {top.length ? top.map(c => (
              <div className="inicio-meter" key={c.name}>
                <div className="inicio-stack"><span style={{fontWeight: 600, fontSize: 14}}>{c.name}</span><small>{c.people} {c.people === 1 ? 'persona' : 'personas'}</small></div>
                <div className={`inicio-bar ${c.average < 50 ? 'bad' : ''}`} role="progressbar" aria-label={c.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.average}><i style={{width: `${c.average}%`}}/></div>
                <b>{c.average}</b>
              </div>
            )) : <p className="inicio-empty">Las competencias aparecen cuando haya actividades calificadas.</p>}
          </div>
          <div className="inicio-card board" style={{gap: 10}}>
            <span className="inicio-next-label" style={{color: 'var(--i-coral)'}}>Resumen para dirección</span>
            <p style={{fontSize: 16, lineHeight: 1.5}}>{report.summary}</p>
            <p className="inicio-muted">Calculado con las actividades y calificaciones registradas. El reporte mensual compara mes contra mes.</p>
          </div>
        </div>
      </section>
      </EnterpriseHomePersonalizer>
    </LocalizedContent>
  );
}

