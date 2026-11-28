import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {loadCompetencyMatrix} from '../../../../lib/validated-evidence-server';
import {LEVEL_LABELS} from '../../../../lib/competency-matrix';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
export const dynamic='force-dynamic';

/** B3.4 · Matriz por competencia: niveles oficiales (con revisión humana) y evidencia validada. */
export default async function CompetencyEvidence({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{c?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const data=await loadCompetencyMatrix(org);if(!data)redirect('/dashboard');
 const {c}=await searchParams,current=data.rows.find(r=>r.key===c)??null;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-evidence"><header className="gx-heading"><p className="gx-eyebrow">{data.organization.name}</p><h1>Competencias con evidencia validada</h1>
  <p>El nivel oficial solo pasa de «Aplica con apoyo» cuando una persona revisora valida la evidencia. El nivel provisional, basado en práctica propia, se muestra aparte. Es un mapa formativo: no ordena personas ni decide contrataciones o ascensos.</p></header>
  <section className="card" aria-labelledby="competency-matrix"><div className="gds-app-heading-row"><h2 id="competency-matrix">Matriz por competencia</h2><a className="btn secondary" href={`/teams/${org}/evidence/export`} download>Descargar CSV para auditoría</a></div>
  <div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Personas por nivel oficial en cada competencia"><table className="ds-mobile-cards"><caption>Personas por nivel oficial</caption><thead><tr><th scope="col">Competencia</th>{LEVEL_LABELS.map(l=><th scope="col" key={l}>{l}</th>)}<th scope="col">Provisional por encima</th></tr></thead><tbody>
   {data.rows.map(r=><tr key={r.key}><th scope="row"><Link prefetch={false} href={`/teams/${org}/evidence?c=${r.key}`} aria-current={current?.key===r.key?'page':undefined}>{r.name}</Link></th>{r.byLevel.map((n,i)=><td key={i}><span className="ds-cell-label">{LEVEL_LABELS[i]}</span>{n}</td>)}<td><span className="ds-cell-label">Provisional por encima</span>{r.provisionalAhead}</td></tr>)}
  </tbody></table></div>
  <p className="muted">«Provisional por encima» cuenta a quienes su práctica propia sugiere un nivel mayor que el validado: candidatos a una revisión humana, no un ascenso.</p></section>
  {current&&<section className="card" aria-labelledby="competency-detail"><h2 id="competency-detail">{current.name}</h2>
   {current.people.length?<ul>{current.people.map(p=><li key={p.user_id}><Link prefetch={false} href={`/teams/${org}/person/${p.user_id}`} translate="no">{p.name}</Link> · {LEVEL_LABELS[p.level]}{p.provisional>p.level?` · provisional: ${LEVEL_LABELS[p.provisional]}`:''}
    {p.validated.length?<ul>{p.validated.map(v=><li key={v.id}><time dateTime={v.observed_at}>{v.observed_at.slice(0,10)}</time> · {v.activity} · {v.score}/4 · revisó {v.reviewer}</li>)}</ul>:<p className="gds-empty-inline">Sin evidencia validada todavía.</p>}</li>)}</ul>:<p className="gds-empty-inline">No hay personas visibles para tu rol.</p>}
  </section>}
  <nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}/skills`}>Volver a habilidades</Link></nav>
 </main></LocalizedContent>;
}
