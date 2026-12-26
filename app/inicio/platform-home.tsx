import Link from 'next/link';
import LocalizedContent from '../components/localization/server';

export type PlatformHomeData = {
  greeting: string;
  name: string;
  isOwner: boolean;
  users: number | null;
  newUsers: number | null;
  paying: number | null;
  organizations: number | null;
  certificates: number | null;
  visits: number | null;
  topPages: {page: string; visits: number}[];
  roadmap: {key: string; label: string; audience: string}[];
};

const fmt = (n: number | null) => (n === null ? '—' : new Intl.NumberFormat('es-MX').format(n));

export default function PlatformHome({data}: {data: PlatformHomeData}) {
  const maxVisits = Math.max(1, ...data.topPages.map(p => p.visits));
  const conversion = data.users && data.paying !== null ? Math.round((data.paying / data.users) * 1000) / 10 : null;
  return (
    <LocalizedContent>
      <section className="inicio-hero platform-hero" aria-label="Resumen de la plataforma">
        <div className="inicio-hero-main">
          <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
            <p className="inicio-eyebrow">Panel de Garciloga · últimos 30 días</p>
            <h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
          </div>
          <div className="inicio-chips">
            <Link prefetch={false} className="inicio-btn" href="/admin">Panel de control</Link>
            <Link prefetch={false} className="inicio-btn ghost" href="/admin/metrics">Visitas</Link>
            {data.isOwner && <Link prefetch={false} className="inicio-btn ghost" href="/admin/marketing/news-drafts">Borradores de marketing</Link>}
          </div>
        </div>
        <div className="inicio-kpis">
          <div className="inicio-kpi"><span className="inicio-kpi-label">Usuarios</span><span className="inicio-kpi-value">{fmt(data.users)}</span><span className="inicio-kpi-note">{data.newUsers === null ? 'Nuevos usuarios: dato no disponible' : `+${fmt(data.newUsers)} en 30 días`}</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">Con plan de pago</span><span className="inicio-kpi-value">{fmt(data.paying)}</span><span className="inicio-kpi-note">{conversion === null ? 'Sin datos' : `${conversion}% del total`}</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">Empresas activas</span><span className="inicio-kpi-value">{fmt(data.organizations)}</span><span className="inicio-kpi-note">con espacio de equipo</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">Certificados emitidos</span><span className="inicio-kpi-value">{fmt(data.certificates)}</span><span className="inicio-kpi-note">en 30 días</span></div>
        </div>
      </section>

      <div className="inicio-row">
        <section className="inicio-card wide" aria-labelledby="paginas-title">
          <div className="inicio-card-head">
            <h2 id="paginas-title">Páginas más visitadas</h2>
            <span className="inicio-muted">{fmt(data.visits)} visitas en 30 días</span>
          </div>
          <p className="inicio-muted">Conteos agregados por sesión del navegador; no son personas únicas.</p>
          {data.topPages.length ? data.topPages.map(p => (
            <div className="inicio-meter" key={p.page}>
              <span style={{fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis'}}>{p.page}</span>
              <div className="inicio-bar"><i style={{width: `${Math.round((p.visits / maxVisits) * 100)}%`}}/></div>
              <b>{fmt(p.visits)}</b>
            </div>
          )) : <p className="inicio-empty">{data.visits === null ? 'No pudimos consultar las visitas de este periodo.' : 'Aún no hay visitas registradas en este periodo.'}</p>}
        </section>

        <section className="inicio-card board platform-roadmap" aria-labelledby="roadmap-title">
          <div className="inicio-card-head">
            <h2 id="roadmap-title">Roadmap</h2>
            <Link prefetch={false} href="/roadmap">Ver público</Link>
          </div>
          {data.roadmap.length ? (
            <ul className="inicio-list">
              {data.roadmap.slice(0, 6).map(r => (
                <li key={r.key} style={{borderColor: 'rgba(234,242,236,.14)'}}><div className="inicio-stack"><span style={{fontWeight: 600}}>{r.label}</span><small style={{color: 'var(--i-board-muted)'}}>{r.audience}</small></div></li>
              ))}
            </ul>
          ) : <p>Todo el roadmap está publicado.</p>}
        </section>
      </div>

      <section className="inicio-grid3" aria-label="Accesos de administración">
        <Link prefetch={false} className="inicio-card" href="/admin/companies" style={{textDecoration: 'none'}}><h2>Empresas</h2><p className="inicio-muted">Altas, contratos y licencias.</p></Link>
        {data.isOwner && <Link prefetch={false} className="inicio-card" href="/admin/usage" style={{textDecoration: 'none'}}><h2>Uso por persona</h2><p className="inicio-muted">Qué secciones se usan y cuáles no.</p></Link>}
        <Link prefetch={false} className="inicio-card" href="/admin/curriculum" style={{textDecoration: 'none'}}><h2>Contenido</h2><p className="inicio-muted">Cursos, revisiones y publicación.</p></Link>
      </section>
    </LocalizedContent>
  );
}
