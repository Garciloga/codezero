import Link from 'next/link';
import type {CSSProperties} from 'react';
import LocalizedContent from '../components/localization/server';
import Radar from './radar';
import OrbitHome from './orbit-home';
import type {DashboardLearning,DashboardCourses} from '../../lib/dashboard-learning';

export type StudentHomeData = {
  locale?: 'es'|'en'|'pt'|'fr';
  canViewTeam?:boolean;
  organizationId: string | null;
  name: string;
  greeting: string;
  dateLabel: string;
  position: {title: string; percent: number | null; done: number | null; total: number; nextTitle: string | null; nextHref: string} | null;
  pickPositionHref: string;
  competencies: {name: string; level: number; expected: number | null; count: number}[];
  strengths: {name: string; level: number}[];
  gaps: {name: string; level: number; expected: number}[];
  notices: {id: string; title: string; href: string; at: string}[];
  unread: number | null;
  portfolio: {published: boolean; shareHref: string | null};
  certificates: number | null;
  roadmap: string[];
  learningUnavailable?:boolean;
  academic?:DashboardLearning;
  courses?:DashboardCourses|null;
  evidenceUnavailable?:boolean;
};

const LEVELS = ['Sin evidencia suficiente', 'Reconoce', 'Aplica con apoyo', 'Aplica solo', 'Sostiene'];

function when(iso: string) {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  if (!Number.isFinite(days) || days < 1) return 'Hoy';
  if (days === 1) return 'Ayer';
  return `Hace ${days} días`;
}

function DetailedStudentHome({data,evidence,translate=(s:string)=>s}: {data: StudentHomeData;evidence?:React.ReactNode;translate?:(s:string)=>string}) {
  const graded = data.competencies.filter(c => c.count >= 3);
  const routePercent = typeof data.position?.percent === 'number' && Number.isFinite(data.position.percent)
    ? Math.max(0, Math.min(100, data.position.percent)) : null;
  const focusCompetencies = graded.slice().sort((a,b) => b.level - a.level).slice(0,4);
  return (
    <LocalizedContent>
      <section className="inicio-hero" aria-label="Resumen de hoy">
        <div className="inicio-hero-main">
          <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
            <p className="inicio-eyebrow">{data.dateLabel}</p>
            <h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
            <p className="inicio-hero-lead">
              {data.position
                ? data.position.done === null
                  ? `Tu ruta de ${data.position.title} está asignada, pero el avance no está disponible.`
                  : `Llevas ${data.position.done} de ${data.position.total} lecciones de tu ruta de ${data.position.title}.`
                : data.learningUnavailable?'No pudimos consultar tu ruta. Vuelve a cargar para reintentar.':'Elige el puesto para el que te quieres preparar y armamos tu ruta.'}
            </p>
          </div>
          <div className="inicio-chips">
            <span className="inicio-chip">{data.unread === null ? 'Avisos no disponibles' : `${data.unread} ${data.unread === 1 ? 'aviso sin leer' : 'avisos sin leer'}`}</span>
            <span className="inicio-chip">{data.certificates === null ? 'Certificados no disponibles' : `${data.certificates} ${data.certificates === 1 ? 'certificado' : 'certificados'}`}</span>
            <span className="inicio-chip">{data.evidenceUnavailable?'Competencias no disponibles':<>{data.strengths.length} {data.strengths.length === 1 ? 'fortaleza comprobada' : 'fortalezas comprobadas'}</>}</span>
          </div>
        </div>
        <div className="inicio-next">
          <span className="inicio-next-label">Tu siguiente paso</span>
          {data.position ? (
            <>
              <h2>{data.position.percent === null ? 'Avance no disponible' : data.position.nextTitle ?? (data.position.done === data.position.total && data.position.total > 0 ? 'Ruta completa: repasa o elige un reto nuevo' : 'Revisa tu ruta para continuar')}</h2>
              <p className="inicio-muted">Ruta {data.position.title}</p>
              {data.position.percent === null
                ? <p className="inicio-muted">Avance no disponible</p>
                : <>
                  <div className="inicio-bar coral" role="img" aria-label={`Avance de la ruta: ${data.position.percent}%`}><i style={{width: `${data.position.percent}%`}}/></div>
                  <p className="inicio-muted">{`${data.position.percent}% de la ruta`}</p>
                </>}
              <Link prefetch={false} className="inicio-btn" href={data.position.nextHref}>{data.position.nextTitle && data.position.percent !== null ? 'Continuar' : 'Ver mi ruta'}</Link>
            </>
          ) : (
            <>
              <h2>{data.learningUnavailable?'Avance no disponible':'Elige tu puesto'}</h2>
              <p className="inicio-muted">Customer Success, Account Manager, Soporte, Onboarding, Project Manager y más.</p>
              <Link prefetch={false} className="inicio-btn" href={data.pickPositionHref}>{data.learningUnavailable?'Ver mi ruta':'Elegir puesto'}</Link>
            </>
          )}
        </div>
      </section>

      <div className="orbit-summary-grid" aria-label="Tu espacio de aprendizaje">
        <section className="orbit-panel orbit-progress-panel" aria-labelledby="orbit-progress-title">
          <div className="orbit-panel-head">
            <h2 id="orbit-progress-title">Avance de mi ruta</h2>
            <Link prefetch={false} href={data.position?.nextHref ?? data.pickPositionHref}>Ver ruta <span aria-hidden="true">↗</span></Link>
          </div>
          <div className="orbit-progress-body">
            <div className="orbit-progress-ring" role="img"
              aria-label={routePercent === null ? 'Avance no disponible' : `${routePercent}% de lecciones completadas`}
              style={{'--orbit-percent': `${routePercent ?? 0}%`} as CSSProperties}>
              <span>{routePercent === null ? '—' : `${routePercent}%`}</span>
            </div>
            <div className="orbit-progress-details">
              <strong>{data.position?.title ?? 'Tu próxima ruta'}</strong>
              <span>{data.position?.done === null || !data.position
                ? 'Empieza a crear tu trayectoria profesional'
                : `${data.position.done} de ${data.position.total} lecciones completadas`}</span>
              <Link prefetch={false} href={data.position?.nextHref ?? data.pickPositionHref}>
                {data.position ? 'Continuar aprendizaje' : 'Explorar programas'} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
        <section className="orbit-panel orbit-shortcuts-panel" aria-labelledby="orbit-shortcuts-title">
          <div className="orbit-panel-head"><h2 id="orbit-shortcuts-title">Accesos rápidos</h2></div>
          <nav className="orbit-quicklinks" aria-label="Accesos rápidos a módulos de formación">
            <Link prefetch={false} href={data.pickPositionHref}><span aria-hidden="true">◎</span>Mi ruta</Link>
            <Link prefetch={false} href="/weekly-cases"><span aria-hidden="true">◇</span>Retos</Link>
            <Link prefetch={false} href="/competencies"><span aria-hidden="true">◈</span>Competencias</Link>
            <Link prefetch={false} href="/certificates"><span aria-hidden="true">✧</span>Certificados</Link>
          </nav>
          <p className="orbit-panel-note">Aprende, demuestra y conserva tus evidencias.</p>
        </section>
        <section className="orbit-panel orbit-skills-panel" aria-labelledby="orbit-skills-title">
          <div className="orbit-panel-head">
            <h2 id="orbit-skills-title">Mis competencias</h2>
            <Link prefetch={false} href="/competencies">Ver todas <span aria-hidden="true">↗</span></Link>
          </div>
          {focusCompetencies.length ? (
            <ul className="orbit-skills-list">
              {focusCompetencies.map(c => (
                <li key={c.name}>
                  <div className="orbit-skill-name"><span>{translate(c.name)}</span><strong>{c.level}/4</strong></div>
                  <div className="orbit-skill-bar" role="img" aria-label={`${translate(c.name)}: nivel ${c.level} de 4`}>
                    <span style={{width: `${Math.max(0, Math.min(4, c.level)) * 25}%`}}/>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="orbit-panel-note">Tus niveles aparecerán al reunir evidencias revisadas. No se muestra un avance estimado.</p>
          )}
        </section>
      </div>

      {evidence}
      <div className="inicio-kpis">
        <div className="inicio-kpi">
          <span className="inicio-kpi-label">Progreso del curso</span>
          <span className="inicio-kpi-value">{data.position?.percent === null || !data.position ? '—' : `${data.position.percent}%`}</span>
          <span className="inicio-kpi-note">{data.position ? data.position.done === null ? 'Avance no disponible' : `${data.position.done} de ${data.position.total} lecciones` : 'Sin ruta elegida'}</span>
        </div>
        <div className="inicio-kpi">
          <span className="inicio-kpi-label">Posición asignada</span>
          <span className="inicio-kpi-value" style={{fontSize: 24}}>{data.position?.title ?? 'Por elegir'}</span>
          <Link prefetch={false} className="inicio-kpi-note" href="/role-training/career-map">Ver mapa de carrera</Link>
        </div>
        <div className="inicio-kpi accent">
          <span className="inicio-kpi-label">Fortalezas</span>
          <span className="inicio-kpi-value">{data.evidenceUnavailable?'—':data.strengths.length}</span>
          <span className="inicio-kpi-note">{data.strengths[0]?.name ?? 'Se calculan con tus evidencias revisadas'}</span>
        </div>
        <div className="inicio-kpi">
          <span className="inicio-kpi-label">Por reforzar</span>
          <span className="inicio-kpi-value">{data.evidenceUnavailable?'—':data.gaps.length}</span>
          <span className="inicio-kpi-note">{data.gaps[0]?.name ?? (graded.length ? 'Sin brechas medidas contra tu puesto' : 'Aún sin competencias evaluadas')}</span>
        </div>
      </div>

      <div className="inicio-row">
        <section className="inicio-card wide" aria-labelledby="radar-title">
          <div className="inicio-card-head">
            <h2 id="radar-title">Radar de competencias</h2>
            <Link prefetch={false} href="/competencies">Ver detalle</Link>
          </div>
          <p className="inicio-muted">Tu nivel actual (0 a 4) contra lo esperado para tu puesto. Solo cuenta evidencia revisada.</p>
          {data.evidenceUnavailable?<p role="status">Competencias no disponibles</p>:graded.length >= 3 ? (
            <>
              <Radar label="Radar de competencias" axes={graded.map(c => ({name: translate(c.name), value: c.level, target: c.expected}))}/>
              <div className="inicio-legend">
                <span><i className="inicio-swatch"/>Tu nivel hoy</span>
                {graded.every(c => c.expected !== null) && <span><i className="inicio-swatch dash"/>Esperado para el puesto</span>}
              </div>
            </>
          ) : graded.length ? (
            <div className="inicio-table">
              <table className="inicio-compact-table">
                <caption className="sr-only">Competencias con evidencia revisada</caption>
                <thead><tr><th scope="col">Competencia</th><th scope="col">Nivel actual</th><th scope="col">Esperado</th></tr></thead>
                <tbody>{graded.map(c => (
                  <tr key={c.name}><th scope="row">{c.name}</th><td>{c.level}/4</td><td>{c.expected === null ? '—' : `${c.expected}/4`}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <p className="inicio-empty">El radar aparece a partir de tres competencias evaluadas. Completa actividades para obtener evidencias revisadas.</p>
          )}
        </section>

        <div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
          <section className="inicio-card" aria-labelledby="fortalezas-title">
            <h2 id="fortalezas-title">Fortalezas</h2>
            {!data.evidenceUnavailable&&data.strengths.length ? data.strengths.map(s => (
              <div className="inicio-tag" key={s.name}><span style={{fontWeight: 600}}>{s.name}</span><span className="inicio-pill ok">{LEVELS[s.level]}</span></div>
            )) : <p className="inicio-empty">{data.evidenceUnavailable?'Competencias no disponibles':'Aparecen cuando aplicas una competencia por tu cuenta y alguien lo revisa.'}</p>}
          </section>
          <section className="inicio-card" aria-labelledby="reforzar-title">
            <h2 id="reforzar-title">Por reforzar</h2>
            {!data.evidenceUnavailable&&data.gaps.length ? data.gaps.map(g => (
              <div className="inicio-tag gap" key={g.name}><span style={{fontWeight: 600}}>{g.name}</span><span className="inicio-pill warn">{g.level} de {g.expected}</span></div>
            )) : <p className="inicio-empty">{data.evidenceUnavailable?'Competencias no disponibles':graded.length ? 'Sin brechas medidas contra el nivel esperado de tu puesto.' : 'Aún no hay evidencia revisada para evaluar brechas frente a tu puesto.'}</p>}
            <Link prefetch={false} className="inicio-btn ghost" href="/role-training/reinforcements">Armar mi plan de refuerzo</Link>
          </section>
        </div>
      </div>

      <div className="inicio-grid3">
        <section className="inicio-card" aria-labelledby="avisos-title">
          <div className="inicio-card-head">
            <h2 id="avisos-title">Avisos y mensajes</h2>
            <Link prefetch={false} href="/notifications">Ver todos</Link>
          </div>
          {data.notices.length ? (
            <ul className="inicio-list">
              {data.notices.map(n => (
                <li key={n.id}><span className="inicio-dot" aria-hidden="true"/><Link prefetch={false} className="inicio-stack" href={n.href}><span style={{fontWeight: 600}}>{n.title}</span><small>{when(n.at)}</small></Link></li>
              ))}
            </ul>
          ) : <p className="inicio-empty">{data.unread === null ? 'No pudimos consultar tus avisos. Intenta abrir el centro de notificaciones.' : 'Estás al día. No tienes avisos sin leer.'}</p>}
        </section>

        <section className="inicio-card" aria-labelledby="perfil-title">
          <div className="inicio-card-head">
            <h2 id="perfil-title">Tu perfil público</h2>
            <span className={`inicio-pill ${data.portfolio.published ? 'ok' : 'none'}`}>{data.portfolio.published ? 'Publicado' : 'Sin publicar'}</span>
          </div>
          <p className="inicio-muted">Tus certificados, proyectos y competencias verificadas en una página con link para tu CV o LinkedIn. Tú eliges qué se muestra.</p>
          {data.portfolio.published && data.portfolio.shareHref ? (
            <>
              <div className="inicio-share"><code>{data.portfolio.shareHref}</code><Link prefetch={false} className="inicio-btn" href={data.portfolio.shareHref}>Ver perfil</Link></div>
              <Link prefetch={false} className="inicio-btn ghost" href="/portfolio">Editar qué se muestra</Link>
            </>
          ) : (
            <Link prefetch={false} className="inicio-btn" href="/portfolio">Publicar mi perfil</Link>
          )}
        </section>

        <section className="inicio-card board" aria-labelledby="logros-title">
          <h2 id="logros-title">Logros y certificados</h2>
          <p className="inicio-kpi-value" style={{color: '#fff'}}>{data.certificates ?? '—'}</p>
          <p className="inicio-muted">{data.certificates === null ? 'No pudimos consultar tus certificados en este momento.' : data.certificates === 0 ? 'Aún no tienes certificados. Revisa los requisitos de certificación de tu ruta.' : data.certificates === 1 ? 'Certificado obtenido. Tiene un código que cualquiera puede verificar.' : 'Certificados obtenidos. Cada uno tiene un código que cualquiera puede verificar.'}</p>
          <Link prefetch={false} className="inicio-btn" href="/certificates">Ver mis certificados</Link>
        </section>
      </div>

      {data.roadmap.length > 0 && (
        <section className="inicio-roadmap" aria-label="Próximamente">
          <strong>Próximamente</strong>
          <ul>{data.roadmap.map(r => <li key={r}>{r}</li>)}</ul>
          <Link prefetch={false} href="/roadmap" style={{fontWeight: 700}}>Ver roadmap</Link>
        </section>
      )}
    </LocalizedContent>
  );
}


export default function StudentHome(props: {data: StudentHomeData;userId?:string;evidence?:React.ReactNode;translate?:(s:string)=>string}) {
  return <OrbitHome data={props.data} userId={props.userId} details={<><DetailedStudentHome {...props} evidence={undefined}/>{props.evidence}</>}/>;
}

