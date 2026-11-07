import Link from 'next/link';
import {redirect} from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import {workspaceUser} from '../../../lib/workspace-server';
import {SIMULATOR_SCENARIOS,SIMULATOR_VERSION,situationSimulatorEnabled} from '../../../lib/situation-simulator';
import {scenarioCatalog} from '../../../lib/differentiators-core.mjs';
import {serverTranslator} from '../../../lib/localization/server';
import '../diferenciadores.css';
export const metadata={title:'Scenario Studio · Garciloga',robots:{index:false,follow:false}};
const BAND={solid:'Sólido',developing:'En desarrollo',start:'Para empezar'} as const;

/** 4.6 Scenario Studio: versioned catalog over the existing simulator, with its rubric made explicit. */
export default async function ScenarioStudio(){
 const session=await workspaceUser();if(!session)redirect('/login');
 const t=await serverTranslator();
 const catalog=scenarioCatalog(SIMULATOR_SCENARIOS,SIMULATOR_VERSION);
 const enabled=situationSimulatorEnabled();
 return <LocalizedContent><main className="wrap d4-page"><p className="muted">SCENARIO STUDIO</p><header className="gx-heading"><h1>Escenarios de práctica</h1></header>
  <p>Cada escenario tiene una versión, sus pasos y una rúbrica explícita. El puntaje describe la práctica en el caso ficticio; no califica desempeño laboral. Cualquier decisión crítica marca la partida para revisión, sin importar el puntaje.</p>
  <div className="d4-products">{catalog.map(s=><article className="card" key={s.key}><span className="pill">{t(s.role)}</span><h2>{t(s.title)}</h2>
   <p>Versión {s.version} · {s.steps} decisiones · {s.critical} opciones críticas</p>
   <details><summary>Rúbrica</summary><ul>{s.rubric.map(r=><li key={r.band}>{BAND[r.band]}: {r.min} puntos o más</li>)}<li>Con una decisión crítica: requiere revisión</li></ul></details>
   {enabled?<Link className="btn secondary" href="/simulator">Practicar en el simulador →</Link>:<p className="muted">El simulador no está activo en este entorno.</p>}</article>)}</div>
  <p className="muted">Para reconocer una práctica como evidencia de competencia se necesita revisión humana en Formación por puesto.</p>
  <p><Link className="btn secondary" href="/diferenciadores">Volver</Link></p>
 </main></LocalizedContent>;
}
